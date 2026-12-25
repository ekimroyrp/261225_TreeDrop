import * as T from 'three/webgpu'
import { at, rampHeight, rampPitch, RAMP_FLAT, RAMP_HALF_WIDTH, shortcut } from './course.js'
import { createGlass } from './glass.js'

const tau = Math.PI * 2
const mat = (color, metalness = 0.12, roughness = 0.37) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const basic = (color) => new T.MeshBasicMaterial({ color, toneMapped: false })

function paint(size, draw, repeat = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  const m = new T.CanvasTexture(canvas)
  m.colorSpace = T.SRGBColorSpace
  if (repeat) m.wrapT = m.wrapS = T.RepeatWrapping
  m.anisotropy = 4
  return m
}

function roadMap() {
  return paint(
    512,
    (ctx, n) => {
      const g = ctx.createLinearGradient(0, 0, n, 0)
      for (const [k, c] of [
        [0, '#753912'],
        [0.055, '#cf8c47'],
        [0.12, '#f2bd73'],
        [0.4, '#fac982'],
        [0.65, '#f5bc71'],
        [0.94, '#d79449'],
        [1, '#81401d'],
      ])
        g.addColorStop(k, c)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, n, n)
      let seed = 71
      const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
      for (let i = 0; i < 8400; i++) {
        ctx.fillStyle = i % 2 ? '#fff4bb12' : '#3119010c'
        ctx.fillRect(rand() * n, rand() * n, rand() + 0.1, rand() * 31)
      }
      for (const x of [57, n - 57]) {
        ctx.fillStyle = '#83400d'
        ctx.fillRect(x - 3, 0, 6, n)
        ctx.fillStyle = '#fff7bd'
        ctx.fillRect(x - 1, 0, 3, n)
      }
      ctx.fillStyle = '#6c310e33'
      ctx.fillRect(0, 0, n, 1)
      ctx.fillStyle = '#fff5c649'
      ctx.fillRect(0, 1, n, 1)
    },
    true
  )
}

// Continuous profile strips share distance coordinates with the simulation.
// Each mesh is drawn in one call, including the gaps and raised bypasses.
class Strips {
  pos = []
  uv = []
  idx = []
  colors = []
  add(frames, profile, repeat = 5) {
    const count = profile.length
    let i = this.pos.length / 3
    for (let k = 0; k < frames.length; k++) {
      const { f, d } = frames[k]
      const w = f.width / 2
      // Bake pools of warm light along the ribbon so distant bulbs illuminate
      // the surface as well as the few bulbs receiving real point lights.
      const spacing = (d - frames[0].d - 1.8) / 3.9
      const bulbDistance = 3.9 * (spacing - Math.round(spacing))
      const shade = 0.8 + 0.09 * Math.cos(d * 0.19) + 0.08 * Math.sin(d * 0.71)
      profile.forEach(([side, offset, h, u], j) => {
        const p = at(f, side * w + offset, h)
        this.pos.push(p.x, p.y, p.z)
        this.uv.push(u, d / repeat)
        const distance = Math.max(0, (1 - Math.abs(side)) * w)
        const pool = 0.96 * Math.exp(-1.42 * (distance * distance + bulbDistance * bulbDistance))
        const light = shade * (0.88 + 0.12 * side) + 0.04 * Math.sin(d * 1.43 + side * 2)
        this.colors.push(light + pool, light + pool * 0.7, light + pool * 0.29)
        const a = i + j
        if (k && j) this.idx.push(a - count - 1, a - count, a, a, a - 1, a - count - 1)
      })
      i += count
    }
  }
  mesh(material, vertexColors = true) {
    const geo = new T.BufferGeometry()
    for (const [name, values, n] of [
      ['position', this.pos, 3],
      ['uv', this.uv, 2],
      ['color', this.colors, 3],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(values, n))
    geo.setIndex(this.idx)
    geo.computeVertexNormals()
    material.side = T.DoubleSide
    material.vertexColors = vertexColors
    return new T.Mesh(geo, material)
  }
}
function chevrons(launch = false) {
  return paint(256, (c, n) => {
    if (launch) {
      c.fillStyle = '#005644'
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#ffc96b'
      for (const x of [8, n - 11]) c.fillRect(x, 0, 3, n)
      c.translate(26, 13)
      c.scale(0.8, 0.9)
      c.strokeStyle = '#ffbe4a'
      c.lineWidth = 6
      c.lineJoin = 'round'
    }
    c.fillStyle = '#fffde2'
    for (let y = 40; y < n; y += 81) {
      c.beginPath()
      c.moveTo(3, y + 5)
      c.lineTo(128, y - 32)
      c.lineTo(253, y + 5)
      c.lineTo(253, y + 33)
      c.lineTo(128, y - 4)
      c.lineTo(3, y + 33)
      c.closePath()
      if (launch) c.stroke()
      c.fill()
    }
  })
}

// One enamel strip for all four kickers. The brass shoulders and end plates
// share the rail mesh, so the curved ramps cost a single extra draw call.
function launchRamps(course, brass) {
  const tops = new Strips()
  for (const ramp of course.ramps) {
    const length = ramp.end - ramp.d
    const frames = Array.from({ length: 25 }, (_, i) => {
      const d = ramp.d + length * (i / 24)
      const f = course.sample(d)
      const h = rampHeight(ramp, d, ramp.x)
      f.p = at(f, ramp.x, h + 0.012)
      f.width = 2 * RAMP_FLAT
      // Express the profile in fractions of the rise. Its outer edge
      // tucks just under the wood even at the shallow start of the curve.
      f.up.multiplyScalar(h + 0.024)
      return { f, d: d - ramp.d }
    })
    tops.add(frames, [[-1, 0.06, 0, 0], [0, 0, 0, 0.5], [1, -0.06, 0, 1]], length)
    const cap = []
    for (const s of [-1, 1]) {
      const bevel = [
        [s, -0.06 * s, 0, 0],
        [s, -0.043 * s, 0.03, 0.25],
        [s, -0.014 * s, 0.03, 0.5],
        [s, 0, 0, 0.75],
        [s, (RAMP_HALF_WIDTH - RAMP_FLAT) * s, -1, 1],
      ]
      if (s < 0) bevel.reverse()
      brass.add(frames, bevel)
      cap.push(...bevel.filter(([, , h]) => h >= 0))
    }
    const lip = frames.at(-1).f
    const base = { ...lip, p: at(lip, 0, -1), width: 2 * RAMP_HALF_WIDTH, up: new T.Vector3() }
    brass.add([{ f: lip, d: 0 }, { f: base, d: 1 }], cap)
  }
  const enamel = mat(0xffffff, 0.23, 0.3)
  enamel.map = enamel.emissiveMap = chevrons(true)
  enamel.emissive.setHex(0xae9b6a)
  return tops.mesh(enamel)
}

function glowMap() {
  return paint(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [s, a] of [
      [0, 1],
      [0.12, 0.44],
      [0.32, 0.13],
      [0.7, 0.036],
      [1, 0],
    ])
      g.addColorStop(s, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
const basis = (f) =>
  new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(f.right, f.up, f.forward.clone().negate())
  )

export function createTrack(scene, course) {
  const group = new T.Group()
  scene.add(group)
  const gold = mat(0xffc45b, 0.78, 0.21),
    dark = mat(0x813910, 0.58),
    rim = mat(0xffcb66, 0.63, 0.25)
  const lanes = new Strips(),
    edges = new Strips(),
    curbs = new Strips(),
    underside = new Strips(),
    fast = new Strips()
  const stripe = paint(
    128,
    (c, n) => {
      c.fillStyle = '#f8efdc'
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#bd0517'
      c.fillRect(0, 64, n, 64)
    },
    true
  )
  const batches = new Map()
  const cube = new T.BoxGeometry(),
    bead = new T.SphereGeometry(1, 8, 6),
    circle = new T.TorusGeometry(1, 0.062, 8, 56)
  const glow = glowMap()
  const warm = basic(0xffedac),
    white = basic(0xfff9da)
  const lightPositions = []
  // Bend the entire cross section at a gap, including the underside,
  // curbs and lamps. The chase camera keeps the underlying course pitch.
  function sample(d) {
    const f = course.sample(d)
    const ramp = course.rampAt(d)
    if (ramp?.fullWidth) {
      const height = rampHeight(ramp, d)
      const angle = rampPitch(ramp, d, height)
      f.p.addScaledVector(f.up, height)
      f.forward.applyAxisAngle(f.right, angle)
      f.up.applyAxisAngle(f.right, angle)
    }
    return f
  }
  function instance(geo, material, p, q, x, y = x, z = x) {
    let batch = batches.get(material)
    if (!batch) batches.set(material, (batch = new Map()))
    if (!batch.has(geo)) batch.set(geo, [])
    batch.get(geo).push(new T.Matrix4().compose(p, q, new T.Vector3(x, y, z)))
  }
  function segment(start, end, ring, railsOnly = false) {
    const frames = []
    const n = Math.ceil((end - start) / 0.41)
    for (let k = 0; k <= n; k++) {
      const d = k === n ? end : start + ((end - start) * k) / n
      frames.push({ d, f: ring ? shortcut(course, ring, d) : sample(d) })
    }
    const bottom = ring ? -0.12 : -0.26
    if (!railsOnly) {
      const top = ring ? fast : lanes
      top.add(
        frames,
        Array.from({ length: 9 }, (_, i) => [i / 4 - 1, 0, 0, i / 8])
      )
      underside.add(frames, [
        [-1, 0, bottom, 0],
        [1, 0, bottom, 1],
      ])
    }
    for (const s of [-1, 1]) {
      const profile = [
        [s, 0, bottom, 0],
        [s, 0.038 * s, 0.095, 0],
        [s, -s * 0.03, 0.16, 0.5],
        [s, -s * 0.19, 0.16, 1],
        [s, -s * 0.22, 0.09, 1],
        [s, -s * 0.23, 0, 1],
      ]
      curbs.add(frames, s > 0 ? profile : profile.reverse(), 1.64)
      const rail = [
        [s, 0.052 * s, 0.13, 0],
        [s, 0.03 * s, 0.21, 0.25],
        [s, -0.04 * s, 0.225, 0.5],
        [s, -0.092 * s, 0.17, 0.75],
        [s, -0.068 * s, 0.126, 1],
      ]
      edges.add(frames, s > 0 ? rail : rail.reverse())
    }
    for (let d = start + 1.8; d < end; d += 3.9) {
      const f = ring ? shortcut(course, ring, d) : sample(d)
      for (const s of [-1, 1]) {
        const p = at(f, s * (f.width / 2 - 0.03), 0.29)
        instance(bead, warm, p, basis(f), 0.088)
        lightPositions.push(p)
      }
    }
    if (railsOnly) return
    for (const { f } of [frames[0], frames.at(-1)])
      instance(cube, rim, at(f, 0, -0.112), basis(f), f.width, 0.23, 0.115)
  }
  let start = -4
  const glass = createGlass(group, course)
  const cuts = [...course.gaps, ...course.glass].sort((a, b) => a.d - b.d)
  for (const cut of cuts) {
    segment(start, cut.d)
    if (course.glass.includes(cut)) segment(cut.d, cut.end, null, true)
    start = cut.end
  }
  segment(start, course.length)
  for (const ring of course.rings) segment(ring.deckStart, ring.deckEnd, ring)
  for (const pane of glass.panels) {
    if (course.glass.some((span) => span.d === pane.d)) continue
    const f = sample(pane.d)
    instance(cube, rim, at(f, 0, -0.089), basis(f), f.width, 0.106, 0.053)
  }
  const deck = mat(0xf1ca9f, 0.64, 0.29)
  deck.map = roadMap()
  const bonus = mat(0xffe882, 0.53, 0.27)
  bonus.map = deck.map
  bonus.emissive.setHex(0x7a3800)
  const candy = mat(0xffffff, 0.07, 0.26)
  candy.map = stripe
  group.add(launchRamps(course, edges))
  group.add(lanes.mesh(deck), fast.mesh(bonus), curbs.mesh(candy), underside.mesh(dark), edges.mesh(gold))

  const marker = new T.PlaneGeometry(1, 1)
  const ao = new T.MeshBasicMaterial({
    color: 0x210b01,
    transparent: true,
    depthWrite: false,
    opacity: 0.66,
    map: paint(128, (ctx, n) => {
      for (let i = 0; i < 35; i++) {
        ctx.fillStyle = 'rgba(255,255,255,.078)'
        ctx.fillRect(i, i, n - i * 2, n - i * 2)
      }
    }),
  })
  const decal = chevrons()
  const arrow = new T.MeshBasicMaterial({
    map: decal, alphaTest: 0.2, alphaToCoverage: true, color: 0xfff9bf, toneMapped: false,
  })
  const arrows = new Strips()
  const twist = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)
  for (const g of course.gaps) {
    const frames = Array.from({ length: 13 }, (_, i) => ({
      d: i / 12, f: sample(g.d - 3.8 + 1.8 * (i / 12)),
    }))
    arrows.add(frames, [[0, -1.13, 0.022, 0], [0, 0, 0.022, 0.5], [0, 1.13, 0.022, 1]], 1)
    const f = sample(g.d)
    instance(cube, white, at(f), basis(f), f.width - 0.34, 0.054, 0.18)
  }
  group.add(arrows.mesh(arrow, false))
  for (const r of course.rings) {
    const f = sample(r.d),
      q = basis(f)
    const p = at(f, r.x, 2.25)
    instance(circle, gold, p, q, 1.66)
    instance(circle, warm, p, q, 1.54)
    instance(cube, rim, at(f, r.x, 5.6), q, 0.037, 3.45, 0.037)
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24
      const b = at(f, r.x + 1.646 * Math.cos(a), 2.25 + 1.646 * Math.sin(a), -0.089)
      instance(bead, white, b, q, 0.066)
      lightPositions.push(b)
    }
  }
  const red = mat(0xab0313, 0.28),
    emerald = mat(0x005343, 0.27)
  const loop = new T.TorusGeometry(0.24, 0.043, 6, 16)
  function present(p, q, size, material) {
    const part = (g, m, x, y, z, sx, sy, sz, rot = 0) => {
      const center = new T.Vector3(x, y, z).multiplyScalar(size).applyQuaternion(q).add(p)
      const orientation = q.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), rot))
      instance(g, m, center, orientation, size * sx, size * sy, size * sz)
    }
    part(cube, material, 0, 0.44, 0, 1, 0.88, 1)
    part(cube, material, 0, 0.84, 0, 1.05, 0.18, 1.05)
    part(cube, rim, 0, 0.48, 0, 1.064, 0.94, 0.153)
    part(cube, rim, 0, 0.48, 0, 0.153, 0.95, 1.064)
    for (const s of [-1, 1]) part(loop, gold, s * 0.19, 1.062, 0, 0.88, 0.47, 0.8, s * 0.48)
  }
  course.obstacles.forEach((o, i) => {
    if (o.gingerbread) return
    const f = sample(o.d)
    instance(marker, ao, at(f, o.x, 0.058), basis(f).multiply(twist), 2.03, 2, 1)
    present(at(f, o.x), basis(f), 1.08, i % 2 ? red : emerald)
  })

  const checker = paint(128, (c) => {
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = (i + j) % 2 ? '#f5db98' : '#144639'
        c.fillRect((i * 128) / 12, j * 64, 11, 64)
      }
  })
  const checkMat = basic(0xffffff)
  checkMat.map = checker
  for (const d of [...course.checkpoints, course.length - 0.4]) {
    const f = sample(d),
      q = basis(f)
    instance(marker, checkMat, at(f, 0, 0.019), q.clone().multiply(twist), f.width - 0.4, 0.77, 1)
    for (const s of [-1, 1]) {
      const x = s * (f.width / 2 - 0.04)
      instance(cube, rim, at(f, x, 1.16), q, 0.083, 2.3, 0.083)
      instance(bead, white, at(f, x, 2.31), q, 0.164)
      instance(cube, red, at(f, x - s * 0.336, 1.96), q, 0.66, 0.43, 0.046)
      lightPositions.push(at(f, x, 2.31))
    }
  }

  const end = sample(course.length)
  const target = at(end, 0, 0, 5.5)
  target.y = 0.66
  const finishQ = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 1, 0),
    Math.atan2(end.right.x, end.right.z) - Math.PI / 2
  )
  instance(marker, ao, target.clone().setY(0.021), finishQ.clone().multiply(twist), 11.8, 10.4, 1)
  const box = (material, x, y, z, w, h, t) => {
    const p = new T.Vector3(x, y, z).applyQuaternion(finishQ).add(target)
    instance(cube, material, p, finishQ, w, h, t)
  }
  box(mat(0x8c0015, 0.01, 0.89), 0, -0.34, 0, 7.4, 0.66, 6.2)
  for (const s of [-1, 1]) {
    box(emerald, s * 3.64, 0.2, 0, 0.2, 1.67, 6.24)
    box(rim, s * 3.64, 1.03, 0, 0.24, 0.14, 6.24)
    box(emerald, 0, 0.2, s * 3.08, 7.38, 1.67, 0.16)
    box(rim, 0, 1.03, s * 3.08, 7.44, 0.14, 0.21)
    box(rim, s * 3.64, 0.2, 0, 0.25, 1.67, 0.8)
    box(rim, 0, 0.2, s * 3.08, 0.83, 1.67, 0.2)
  }
  for (const [m, entries] of batches)
    for (const [g, ms] of entries) {
      const mesh = new T.InstancedMesh(g, m, ms.length)
      ms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
      group.add(mesh)
    }

  // Soft pools of light and small lens halos are shared by all rail bulbs.
  const haloMaterial = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    depthWrite: false,
    color: 0xffaa3b,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
  })
  // Several coils can share the view. Don't evict nearby bulbs when a
  // distant section comes into range earlier in the course.
  const halos = new T.InstancedMesh(marker, haloMaterial, lightPositions.length)
  halos.frustumCulled = false
  halos.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(halos)
  const transform = new T.Matrix4(),
    scale = new T.Vector3()
  function update(camera, race) {
    glass.update(race)
    let n = 0
    for (const p of lightPositions) {
      const distance = p.distanceToSquared(camera.position)
      if (distance >= 900) continue
      const size = 1.33 * (1 - T.MathUtils.smoothstep(distance, 576, 900))
      scale.set(size, size, 1)
      halos.setMatrixAt(n++, transform.compose(p, camera.quaternion, scale))
    }
    halos.count = n
    halos.instanceMatrix.needsUpdate = true
  }
  return { target, update, lights: lightPositions, group }
}
