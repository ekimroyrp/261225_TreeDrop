import * as T from 'three/webgpu'
import { at, lerp, smoothstep } from './course.js'

// Contact breaks the surface behind the rider. The rails remain continuous,
// so even a slow crossing is safe. A jump can leave whole panes untouched.
export class GlassPanels {
  constructor(spans, onCrack) {
    this.onCrack = onCrack
    this.bridges = spans.map(({ d, end }) => {
      const n = Math.ceil((end - d) / 2.4)
      return Array.from({ length: n }, (_, i) => ({
        d: lerp(d, end, i / n),
        end: lerp(d, end, (i + 1) / n),
        impact: null,
      }))
    })
    this.panels = this.bridges.flat()
  }

  update(race) {
    const { phase, d, x, air, branch, elapsed } = race
    if (d < this.previous || phase === 'return' || phase === 'intro' || phase === 'drop') {
      for (const panel of this.panels) panel.impact = null
    } else if (phase === 'race' && !air && !branch) {
      // Sweep continuous ground contact across frame skips. Landing is a
      // point contact, so never mark the glass passed over while airborne.
      const from = this.previous ?? d
      for (const panel of this.panels) {
        if (panel.impact || d < panel.d || from >= panel.end) continue
        const contact = Math.max(from, panel.d)
        const time = from < d ? lerp(this.lastTime, elapsed, (contact - from) / (d - from)) : elapsed
        panel.impact = { d: contact, x, time }
        this.onCrack?.(panel)
      }
    }
    this.previous = phase === 'race' && !air && !branch ? d : undefined
    this.lastTime = elapsed
  }
}

// The clear center lets the lower coils show through. Etched edges, a pair
// of reflected light bands and tiny inclusions catch light on approach.
function crystal(rand) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const frost = ctx.createLinearGradient(0, 0, 512, 0)
  for (const [u, color] of [
    [0, '#efffffef'],
    [0.08, '#83edffbd'],
    [0.3, '#65cdfd8c'],
    [0.7, '#78daf994'],
    [0.92, '#96f3ffbf'],
    [1, '#f1ffffef'],
  ]) frost.addColorStop(u, color)
  ctx.fillStyle = frost
  ctx.fillRect(0, 0, 512, 256)
  ctx.save()
  ctx.transform(1, 0, -0.65, 1, 0, 0)
  ctx.fillStyle = '#edffff50'
  for (const [x, w] of [[132, 6], [148, 31], [455, 8], [470, 2]]) ctx.fillRect(x, 0, w, 256)
  ctx.restore()
  ctx.fillStyle = '#f5ffff99'
  for (let i = 0; i < 720; i++) {
    const x = rand() ** 2 * 256
    const size = rand() ** 3 * 1.7 + 0.2
    ctx.fillRect(i % 2 ? x : 512 - x, rand() * 256, size, size)
  }
  ctx.strokeStyle = '#caffffbf'
  ctx.lineWidth = 3
  ctx.strokeRect(2, 2, 508, 252)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    emissive: 0x085272,
    metalness: 0.38,
    roughness: 0.08,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
}

// A pane is already made of shards. They share smooth normals and UVs
// until contact exposes the cut edges and sets the pieces spinning.
function makePane(panel, sample, rand, buffers) {
  const frame = sample((panel.d + panel.end) / 2)
  const cols = Math.max(3, Math.ceil(frame.width / 0.72))
  const rows = 4
  const { vertices, normals, colors, uv, indices, rims } = buffers
  const shards = []
  function point(i, j) {
    const u = (i + (i && i < cols ? (rand() - 0.5) * 0.67 : 0)) / cols
    const v = (j + (j && j < rows ? (rand() - 0.5) * 0.57 : 0)) / rows
    const d = lerp(panel.d, panel.end, v)
    const f = sample(d)
    const x = (f.width - 0.2) * (u - 0.5)
    return { u, v, x, d, p: at(f, x), normal: f.up }
  }
  // Split off a few small chips. These flick up through the reflections
  // while the heavier shards fall away below the rails.
  function cut(a, b) {
    const t = 0.12 + rand() * 0.25
    return {
      u: lerp(a.u, b.u, t),
      v: lerp(a.v, b.v, t),
      x: lerp(a.x, b.x, t),
      d: lerp(a.d, b.d, t),
      p: a.p.clone().lerp(b.p, t),
      normal: a.normal.clone().lerp(b.normal, t).normalize(),
    }
  }
  function triangle(a, b, c) {
    if (rand() > 0.15) return shard(a, b, c)
    const ab = cut(a, b), ac = cut(a, c)
    shard(a, ab, ac, true)
    shard(ab, b, ac)
    shard(b, c, ac)
  }
  function shard(a, b, c, chip = false) {
    const center = a.p.clone().add(b.p).add(c.p).multiplyScalar(1 / 3)
    const d = (a.d + b.d + c.d) / 3
    const x = (a.x + b.x + c.x) / 3
    const axis = new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
    const spin = (rand() < 0.5 ? -1 : 1) * (chip ? 32 : 5 + rand() * 14)
    const velocity = frame.forward.clone().multiplyScalar(rand() * 3 - 1)
    velocity.addScaledVector(frame.up, chip ? 3 + rand() * 5 : -1.1 - rand() * 4.2)
    const offset = vertices.length / 3
    for (const { p, normal, u, v } of [a, b, c]) {
      vertices.push(p.x, p.y, p.z)
      normals.push(normal.x, normal.y, normal.z)
      colors.push(1, 1, 1)
      uv.push(u, v)
    }
    indices.push(offset, offset + 1, offset + 2)
    // Each edge starts folded flat. The two rims open on impact.
    for (const { p, normal } of [a, b, c]) {
      vertices.push(p.x, p.y, p.z, p.x, p.y, p.z)
      normals.push(normal.x, normal.y, normal.z, normal.x, normal.y, normal.z)
      colors.push(1.8, 2.8, 3.5, 0.13, 0.64, 1.2)
      uv.push(0, 0, 0, 0)
    }
    for (let i = 0; i < 3; i++) {
      const j = offset + 3 + i * 2
      const k = offset + 3 + ((i + 1) % 3) * 2
      rims.push(j, k, k + 1, j, k + 1, j + 1)
    }
    shards.push({ center, x, d, offset, axis, spin, velocity, launch: null })
  }
  let last
  for (let j = 0; j <= rows; j++) {
    const next = Array.from({ length: cols + 1 }, (_, i) => point(i, j))
    if (last) {
      for (let i = 0; i < cols; i++) {
        const a = last[i], b = last[i + 1], c = next[i + 1], d = next[i]
        if (a.p.distanceToSquared(c.p) < b.p.distanceToSquared(d.p)) {
          triangle(a, b, c)
          triangle(a, c, d)
        } else {
          triangle(a, b, d)
          triangle(b, c, d)
        }
      }
    }
    last = next
  }
  return { panel, shards, right: frame.right, settled: false }
}

// A whole bridge uses one draw call. Only draw the bevels while fracturing.
function makeBridge(panels, sample, rand, material) {
  const buffers = { vertices: [], normals: [], colors: [], uv: [], indices: [], rims: [] }
  const panes = panels.map((panel) => makePane(panel, sample, rand, buffers))
  const { vertices, normals, colors, uv, indices, rims } = buffers
  const geometry = new T.BufferGeometry()
  const position = new T.Float32BufferAttribute(vertices, 3).setUsage(T.DynamicDrawUsage)
  const normal = new T.Float32BufferAttribute(normals, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices.concat(rims))
  geometry.setDrawRange(0, indices.length)
  const mesh = new T.Mesh(geometry, material)
  mesh.renderOrder = -1
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius += 3
  const p = new T.Vector3(), n = new T.Vector3(), center = new T.Vector3(), spin = new T.Quaternion()
  function update(race, now) {
    if (!panels.some((panel) => panel.impact)) {
      if (geometry.drawRange.count === indices.length) return
      mesh.visible = true
      geometry.setDrawRange(0, indices.length)
      position.array.set(vertices)
      normal.array.set(normals)
      for (const pane of panes) {
        pane.settled = false
        for (const shard of pane.shards) shard.launch = null
      }
      position.needsUpdate = normal.needsUpdate = true
      return
    }
    if (!mesh.visible) return
    let changed = false
    for (const pane of panes) {
      const hit = pane.panel.impact
      if (!hit || pane.settled) continue
      changed = true
      let remaining = false
      for (const shard of pane.shards) {
        const { offset, d, x } = shard
        const age = now - hit.time - Math.hypot(d - hit.d, x - hit.x) * 0.022
        if (age < 0) {
          remaining = true
          continue
        }
        // Use actual progress for release so braking never opens a hole
        // under the rider. Let loose shards keep falling during a crash.
        if (shard.launch === null && (race.d >= d || race.phase !== 'race')) {
          const passed = race.phase === 'race' && race.speed > 0 ? (race.d - d) / race.speed : 0
          shard.launch = now - Math.min(passed, age)
        }
        const t = shard.launch === null ? 0 : now - shard.launch
        const crack = smoothstep(age, 0, 0.035)
        const scale = 1 - smoothstep(t, 0.42, 0.72)
        if (scale > 0) remaining = true
        spin.setFromAxisAngle(shard.axis, t * shard.spin)
        center.copy(shard.center).addScaledVector(shard.velocity, t)
        center.addScaledVector(pane.right, Math.sign(x - hit.x) * t * 1.9)
        center.y -= 11 * t * t
        for (let i = 0; i < 3; i++) {
          n.fromArray(normals, (offset + i) * 3).applyQuaternion(spin)
          p.fromArray(vertices, (offset + i) * 3).sub(shard.center).applyQuaternion(spin)
          p.multiplyScalar(scale * (1 - 0.07 * crack)).add(center)
          const edge = offset + 3 + 2 * i
          p.toArray(position.array, (offset + i) * 3)
          p.toArray(position.array, edge * 3)
          p.lerp(center, -0.055 * crack).addScaledVector(n, -0.032 * crack * scale)
          p.toArray(position.array, (edge + 1) * 3)
          n.toArray(normal.array, (offset + i) * 3)
          n.toArray(normal.array, edge * 3)
          n.toArray(normal.array, (edge + 1) * 3)
        }
      }
      pane.settled = !remaining
    }
    if (changed) {
      geometry.setDrawRange(0, indices.length + rims.length)
      mesh.visible = panes.some((pane) => !pane.settled)
      position.needsUpdate = normal.needsUpdate = true
    }
  }
  return { mesh, update }
}

export function createGlass(group, course, onCrack) {
  const deck = new GlassPanels(course.glass, onCrack)
  let seed = 1448
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const material = crystal(rand)
  const bridges = deck.bridges.map((panels) => makeBridge(panels, course.sample, rand, material))
  for (const bridge of bridges) group.add(bridge.mesh)
  function update(race) {
    deck.update(race)
    const age = race.phase === 'fall' ? race.age : race.phase === 'break' ? race.tumble.flight + race.age : 0
    for (const bridge of bridges) bridge.update(race, race.elapsed + age)
  }
  return { panels: deck.panels, update }
}
