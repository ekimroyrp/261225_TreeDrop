import * as THREE from 'three/webgpu'
import { RADIUS as radius } from './course.js'

const tau = 2 * Math.PI

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Bake a small linear HDR panorama once. Bright panes and individual bulbs
// survive the roughness filter while the darker areas give glossy objects depth.
export function createEnvironment() {
  const w = 1024,
    h = w / 2
  const rgb = new Float32Array(w * h * 4)
  const rand = randomStream(20261225)
  for (let y = 0; y < h; y++) {
    const elevation = ((y - h / 2) * tau) / w
    const height = Math.tan(elevation)
    const floor = elevation < -0.33
    const ambient = floor ? 0.073 : 0.047 + Math.max(0, elevation) * 0.05
    for (let x = 0; x < w; x++) {
      const i = (x + y * w) * 4
      const angle = (x * tau) / w
      const wall = (((4 * x) / w + 0.46) % 1) - 0.5
      const ribbon = elevation + 0.73 + 0.23 * Math.sin(angle * 2)
      const trim = Math.abs(Math.abs(ribbon) - 0.14) < 0.024
      const base = ambient + (trim ? 0.52 : Math.abs(ribbon) < 0.14 ? 0.1 : 0)
      rgb[i] = base
      rgb[i + 1] = base * (floor ? 0.51 : 0.8)
      rgb[i + 2] = base * (floor ? 0.32 : 0.72)
      rgb[i + 3] = 1

      // View through the muntins at an angle. Reflect a cool window and a
      // warm one so the lacquer changes as the rider circles the tree.
      if (Math.abs(wall) > 0.2 || (x > 670 && x < 975) || elevation < -0.16 || elevation > 0.82) continue
      const u = Math.tan((wall * Math.PI) / 2) * 1.6 + 0.5
      const v = (height / Math.cos((wall * Math.PI) / 2) + 0.16) * 0.86
      if (
        u < 0 ||
        u > 1 ||
        v < 0 ||
        v > 1 ||
        Math.abs(u - 0.5) < 0.032 ||
        Math.abs(v - 0.34) < 0.03 ||
        Math.abs(v - 0.7) < 0.03
      )
        continue
      const cool = x < w / 2
      const luminance = (cool ? 2.2 : 3.2) * (0.35 + v) * (1.1 - Math.abs(u - 0.5))
      rgb[i] = luminance * (cool ? 0.62 : 1)
      rgb[i + 1] = luminance * 0.83
      rgb[i + 2] = luminance * (cool ? 1.35 : 0.63)
    }
  }

  // Pine spray silhouettes break up the outlines of the reflections.
  for (let j = 0; j < 88; j++) {
    const x0 = rand() * w,
      y0 = h * (0.34 + 0.53 * rand())
    const dx = (rand() - 0.5) * 170,
      dy = -50 * rand()
    for (let b = 0; b < 85; b++) {
      const t = b / 85
      const nx = (rand() - 0.5) * 54 * (1 - t * 0.72)
      const ny = (rand() - 0.65) * 44 * (1 - t * 0.72)
      for (let k = 0; k < 28; k++) {
        const x = Math.floor(x0 + t * dx + (k * nx) / 28) & (w - 1)
        const y = Math.floor(y0 + t * dy + (k * ny) / 28)
        const i = (x + y * w) * 4
        rgb[i] = 0.017
        rgb[i + 1] = 0.062
        rgb[i + 2] = 0.034
      }
    }
  }

  for (let j = 0; j < 106; j++) {
    const cx = (j * w) / 106,
      cy = h * (0.51 + 0.25 * Math.sin(cx * 0.031) + 0.19 * rand())
    const r = 1.3 + 4.2 * rand(),
      spread = Math.ceil(r * 4)
    const intensity = 5 + 38 * rand()
    const cool = j % 9 === 0
    for (let y = -spread; y <= spread; y++) {
      for (let x = -spread; x <= spread; x++) {
        const d = (x * x + y * y) / (r * r)
        const brightness = intensity * (d <= 1 ? 1 : 0.04 * Math.exp(-0.25 * d))
        const i = ((Math.floor(cx + x) & (w - 1)) + Math.floor(cy + y) * w) * 4
        rgb[i] += brightness * (cool ? 0.43 : 1)
        rgb[i + 1] += brightness * (cool ? 0.78 : 0.58)
        rgb[i + 2] += brightness * (cool ? 1.2 : 0.22)
      }
    }
  }
  const data = new Uint16Array(rgb.length)
  for (let i = 0; i < rgb.length; i++) data[i] = THREE.DataUtils.toHalfFloat(rgb[i])
  const env = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
  env.mapping = THREE.EquirectangularReflectionMapping
  env.colorSpace = THREE.LinearSRGBColorSpace
  env.minFilter = env.magFilter = THREE.LinearFilter
  env.needsUpdate = true
  return env
}

// One tile spans half the circumference. Repeat the pigment and relief
// together so both sides carry the same upright, unmirrored gold mark.
function paintedGlass(mark) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const center = canvas.width / 2
  const ctx = canvas.getContext('2d')
  const rand = randomStream(1864)
  ctx.fillStyle = '#df0010'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(center, center)
  ctx.fillStyle = '#ffda75'
  for (let i = 0; i < 280; i++) {
    const x = Math.floor(rand() * canvas.width) - center
    const y = (Math.asin(2 * rand() - 1) * canvas.height) / Math.PI
    if (Math.hypot(x, y) < 188 || Math.abs(y) > 455) continue
    const size = 0.5 + 1.8 * rand()
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / Math.cos((y * Math.PI) / canvas.height), size)
    if (i % 11 === 0) {
      ctx.beginPath()
      ctx.moveTo(0, -6)
      for (let j = 0; j < 4; j++) {
        ctx.quadraticCurveTo(0.5, -0.5, 6, 0)
        ctx.rotate(Math.PI * 0.5)
      }
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.arc(0, 0, 1, 0, tau)
      ctx.fill()
    }
    ctx.restore()
  }
  const foil = goldLeaf(mark, rand, canvas.width)
  ctx.drawImage(foil.color, -foil.size / 2, -foil.size / 2)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const normalMap = new THREE.CanvasTexture(foil.normals)
  map.wrapS = normalMap.wrapS = THREE.RepeatWrapping
  map.repeat.x = normalMap.repeat.x = 2
  normalMap.repeat.y = canvas.height / foil.size
  normalMap.offset.y = (1 - normalMap.repeat.y) / 2
  return { map, normalMap }
}

// Use the original two-tone mark as a stencil. Slightly tilted flakes in
// a small normal map reflect the room independently under the clear coat.
function goldLeaf(mark, rand, tileWidth) {
  const size = 400
  const color = document.createElement('canvas')
  const normals = document.createElement('canvas')
  color.width = color.height = normals.height = size
  normals.width = tileWidth
  const pigment = color.getContext('2d')
  const relief = normals.getContext('2d')
  pigment.imageSmoothingQuality = 'high'
  pigment.drawImage(mark, 0, 0, size, size)
  const ink = pigment.getImageData(0, 0, size, size)
  const facets = relief.createImageData(size, size)
  for (let i = 0; i < ink.data.length; i += 4) {
    const coverage = THREE.MathUtils.clamp((ink.data[i] - 8) / 239, 0, 1)
    const flake = rand()
    const grain = 0.76 + flake * 0.43
    ink.data[i] = 277 * grain
    ink.data[i + 1] = 204 * grain
    ink.data[i + 2] = 96 * grain + (flake > 0.93 ? 80 : 0)
    ink.data[i + 3] = 255 * coverage
    const tilt = coverage * (flake > 0.88 ? 74 : 36)
    facets.data[i] = 128 + tilt * (rand() - 0.5)
    facets.data[i + 1] = 128 + tilt * (rand() - 0.5)
    facets.data[i + 2] = facets.data[i + 3] = 255
  }
  pigment.putImageData(ink, 0, 0)
  relief.fillStyle = '#8080ff'
  relief.fillRect(0, 0, tileWidth, size)
  relief.putImageData(facets, (tileWidth - size) / 2, 0)
  return { color, normals, size }
}

function crown(gold) {
  // Spin a rolled metal lip, then stamp scallops into the skirt.
  const profile = [
    [0.093, 0.401],
    [0.094, 0.413],
    [0.086, 0.427],
    [0.083, 0.432],
    [0.083, 0.466],
    [0.087, 0.469],
    [0.087, 0.476],
    [0.081, 0.478],
    [0.081, 0.483],
    [0.087, 0.486],
    [0.087, 0.491],
    [0.08, 0.495],
    [0.033, 0.495],
    [0.028, 0.505],
    [0, 0.505],
  ]
  const segments = 144
  const skirt = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments
  )
  const pos = skirt.attributes.position
  for (let k = 0; k <= segments; k++) {
    const crimp = Math.cos((tau * 18 * k) / segments)
    for (let j = 0; j < 5; j++) {
      const i = k * profile.length + j
      const scale = 1 + (j < 3 ? 0.047 : 0.027) * crimp
      pos.setXYZ(i, pos.getX(i) * scale, pos.getY(i) + (j === 0 ? crimp * 0.01 : 0), pos.getZ(i) * scale)
    }
  }
  skirt.computeVertexNormals()
  const cap = new THREE.Mesh(skirt, gold)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.005, 10, 48), gold)
  ring.position.y = 0.535
  cap.add(ring)
  return cap
}

// Break a sphere into irregular curved triangular plates. Splitting at shared
// edge midpoints keeps the shell closed in the first frame after impact.
function brokenShell(rand) {
  const seed = new THREE.IcosahedronGeometry(radius, 1)
  const original = seed.attributes.position
  const positions = [],
    normals = [],
    colors = [],
    plates = []
  const red = new THREE.Color('#ff0820'),
    lining = new THREE.Color('#ffdf9a')
  const vertex = (i) => {
    const p = new THREE.Vector3().fromBufferAttribute(original, i)
    p.x += 0.05 * Math.sin(p.z * 41)
    p.z += 0.05 * Math.sin(p.y * 33)
    p.y += 0.04 * Math.sin(p.x * 27)
    return p.setLength(radius)
  }
  for (let i = 0; i < original.count; i += 3) {
    const a = vertex(i),
      b = vertex(i + 1),
      c = vertex(i + 2)
    const ab = a.clone().add(b).setLength(radius)
    const bc = b.clone().add(c).setLength(radius)
    const ca = c.clone().add(a).setLength(radius)
    const center = a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3)
    const start = positions.length
    for (const tri of [
      [a, ab, ca],
      [b, bc, ab],
      [c, ca, bc],
      [ab, bc, ca],
    ]) {
      for (const back of [false, true]) {
        if (back) tri.reverse()
        for (const p of tri) {
          positions.push(p.x - center.x, p.y - center.y, p.z - center.z)
          const scale = (back ? -1 : 1) / radius
          normals.push(scale * p.x, scale * p.y, scale * p.z)
          const color = back ? lining : red
          colors.push(color.r, color.g, color.b)
        }
      }
    }
    const axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
    const flat = new THREE.Quaternion().setFromUnitVectors(
      center.clone().normalize(),
      new THREE.Vector3(0, rand() < 0.26 ? -1 : 1, 0)
    )
    plates.push({
      start,
      end: positions.length,
      center,
      axis,
      flat,
      spin: (rand() - 0.5) * 45,
      lift: 1 + rand() * 5.9,
      burst: 3 + rand() * 9,
    })
  }
  seed.dispose()
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  const normal = new THREE.Float32BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.15,
      metalness: 0.55,
    })
  )
  mesh.frustumCulled = false
  const center = new THREE.Vector3(),
    point = new THREE.Vector3(),
    spin = new THREE.Quaternion()
  function scatter(t, rotation, velocity) {
    for (const part of plates) {
      center.copy(part.center).applyQuaternion(rotation)
      const flight = bounce(center.y + radius, part.lift, t)
      const slide = (1 - Math.exp(-2.15 * t)) / 2.15
      center.x += slide * (center.x * part.burst + 0.21 * velocity.x)
      center.z += slide * (center.z * part.burst + 0.21 * velocity.z)
      spin.setFromAxisAngle(part.axis, part.spin * slide).multiply(rotation)
      spin.slerp(part.flat, THREE.MathUtils.smoothstep(t, 0.54, 1.11))
      let minY = Infinity
      for (let i = part.start; i < part.end; i += 3) {
        point.fromArray(positions, i).applyQuaternion(spin).add(center)
        point.toArray(position.array, i)
        minY = Math.min(minY, point.y)
        point.fromArray(normals, i).applyQuaternion(spin).toArray(normal.array, i)
      }
      // Translate every vertex together when a rotating corner hits the floor.
      const dy = Math.max(flight - center.y, -minY)
      for (let i = part.start + 1; i < part.end; i += 3) position.array[i] += dy
    }
    position.needsUpdate = normal.needsUpdate = true
  }
  return { mesh, scatter }
}

// Closed-form contacts let a missed frame jump straight to the correct bounce.
function bounce(height, lift, t) {
  const g = 21
  let speed = Math.sqrt(lift * lift + 2 * g * height)
  t -= (lift + speed) / g
  if (t <= 0) return -t * (speed + 0.5 * g * t)
  while (speed > 0.2) {
    speed *= 0.36
    const flight = (2 * speed) / g
    if (t < flight) return t * (speed - 0.5 * g * t)
    t -= flight
  }
  return 0
}

export function createBauble(scene, mark) {
  const { map, normalMap } = paintedGlass(mark)
  const lacquer = new THREE.MeshPhysicalMaterial({
    map,
    normalMap,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    roughness: 0.09,
    metalness: 0.77,
    emissive: 0x54010b,
    emissiveIntensity: 0.48,
  })
  const gold = new THREE.MeshStandardMaterial({
    color: 0xfbad44,
    metalness: 0.88,
    roughness: 0.19,
  })
  const shell = new THREE.Mesh(new THREE.SphereGeometry(radius, 80, 48), lacquer)
  const ball = new THREE.Group()
  const cap = crown(gold)
  ball.add(shell, cap)

  const rand = randomStream(9721)
  const fragments = new THREE.Group()
  const broken = brokenShell(rand)
  const looseCap = cap.clone()
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({
      color: 0xffdf8a,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
    84
  )
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  sparks.frustumCulled = false
  const spray = Array.from({ length: sparks.count }, () => {
    const a = tau * rand(),
      speed = 0.5 + 6 * rand()
    return new THREE.Vector3(speed * Math.cos(a), 2 + 7 * rand(), speed * Math.sin(a))
  })
  fragments.add(broken.mesh, looseCap, sparks)
  fragments.visible = false
  scene.add(ball, fragments)

  const rotation = new THREE.Quaternion(),
    motion = new THREE.Vector3()
  const restingCap = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2)
  const matrix = new THREE.Matrix4(),
    pivot = new THREE.Vector3()
  function shatter(position, velocity) {
    motion.copy(velocity)
    rotation.copy(ball.quaternion)
    fragments.position.set(position.x, position.y - radius, position.z)
    ball.visible = false
    fragments.visible = true
    updateShards(0)
  }
  function updateShards(t) {
    if (!fragments.visible) return
    broken.scatter(t, rotation, motion)
    const slide = (1 - Math.exp(-2.15 * t)) / 2.15
    pivot.set(0, 0.47, 0).applyQuaternion(rotation)
    looseCap.position.set(
      pivot.x + (motion.x * 0.17 + 1.9) * slide,
      Math.max(0.096, bounce(Math.max(0, pivot.y + radius), 4, t)),
      pivot.z + (motion.z * 0.17 - 1.1) * slide
    )
    looseCap.rotation.set(0, 8 * slide, -5 * slide)
    looseCap.quaternion.premultiply(rotation).slerp(restingCap, THREE.MathUtils.smoothstep(t, 0.25, 0.88))
    looseCap.position.sub(pivot.set(0, 0.47, 0).applyQuaternion(looseCap.quaternion))

    sparks.visible = t < 0.85
    if (sparks.visible) {
      spray.forEach((v, i) => {
        const glow = 0.034 * (1 - t / 0.85) * (0.68 + 0.32 * Math.sin(i + t * 28))
        matrix.makeScale(glow, glow * 1.7, glow)
        matrix.setPosition(v.x * slide, bounce(0.08, v.y, t), v.z * slide)
        sparks.setMatrixAt(i, matrix)
      })
      sparks.instanceMatrix.needsUpdate = true
    }
  }
  function reset() {
    fragments.visible = false
  }
  function dispose() {
    ball.removeFromParent()
    fragments.removeFromParent()
    shell.geometry.dispose()
    cap.traverse((mesh) => mesh.geometry.dispose())
    map.dispose()
    normalMap.dispose()
    lacquer.dispose()
    gold.dispose()
    broken.mesh.geometry.dispose()
    broken.mesh.material.dispose()
    sparks.geometry.dispose()
    sparks.material.dispose()
    sparks.dispose()
  }
  return { ball, shatter, updateShards, reset, dispose }
}
