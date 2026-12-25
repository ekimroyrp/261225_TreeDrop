import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2
const templates = new WeakMap()
const brass = 0xc5893e,
  gilt = 0xffd274,
  walnut = 0x542918

// One set of buffers per room. Both opposing windows use the same local axes.
export function createDrapery(wall) {
  const room = wall.parent ?? wall
  if (!templates.has(room)) templates.set(room, buildWindow())
  wall.add(templates.get(room).clone())
}

function buildWindow() {
  const group = new T.Group()
  group.position.x = -16
  const wood = [],
    metal = [],
    velvet = []
  function add(batch, geometry, tint) {
    const color = new T.Color(tint)
    const count = geometry.attributes.position.count
    const colors = new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, color.r, color.g, color.b)
    batch.push(geometry.setAttribute('color', colors))
  }
  function box(x, y, z, w, h, depth, tint, batch = wood) {
    add(batch, new T.BoxGeometry(w, h, depth).translate(x, y, z), tint)
  }
  function bead(x, y, z, size, tint = gilt) {
    add(metal, new T.SphereGeometry(size, 12, 8).translate(x, y, z), tint)
  }
  function cord(points, radius, tint = gilt) {
    const path = new T.CatmullRomCurve3(points)
    add(metal, new T.TubeGeometry(path, Math.max(12, points.length), radius, 5), tint)
  }
  function batch(parts, material) {
    material.vertexColors = true
    group.add(new T.Mesh(mergeGeometries(parts), material))
    for (const part of parts) part.dispose()
  }

  // Stepped sash beads catch light along the edges of the recessed panes.
  for (const x of [-22.5, 0, 22.5]) {
    const w = x === 0 ? 1.76 : 1.12
    box(x, 68, 0.48, w, 84, 1.6, 0x301914)
    box(x, 68, 1.48, w - 0.37, 84, 0.42, walnut)
    box(x - w / 2 + 0.08, 68, 1.27, 0.16, 84, 0.075, 0x927765)
  }
  for (const y of [47, 68, 89]) {
    box(0, y, 0.41, 90, 1.08, 1.52, 0x301914)
    box(0, y, 1.32, 90, 0.71, 0.36, walnut)
    box(0, y + 0.45, 1.17, 90, 0.18, 0.045, 0x857b76)
  }
  box(0, 68, 1.83, 2.8, 1.62, 0.38, brass, metal)
  bead(0, 68, 2.25, 0.64)
  box(1.1, 68, 2.55, 2.4, 0.54, 0.58, gilt, metal)
  for (const s of [-1, 1]) {
    box(s * 46.3, 68, 0.9, 3.8, 85, 3, walnut)
    box(s * 44.8, 68, 2.5, 0.92, 86, 0.57, 0x76462c)
    box(s * 45.45, 68, 2.5, 0.28, 86, 0.34, brass, metal)
  }
  box(0, 111.2, 1.2, 97, 3, 3, walnut)
  box(0, 112.7, 1.88, 99, 0.85, 4, 0x70412b)
  box(0, 110, 2.71, 96, 0.41, 0.41, brass, metal)
  box(0, 23.25, 1, 96, 4, 2.2, walnut)
  box(0, 24.28, 1.54, 98, 1.25, 3.32, 0x35180e)
  box(0, 25.41, 2.17, 100, 1.3, 5.16, 0x804428)
  box(0, 25.49, 4.78, 100, 0.26, 0.24, brass, metal)
  box(0, 26.03, 2, 100.5, 0.4, 5.7, 0x926347)

  const pole = new T.CylinderGeometry(0.55, 0.55, 126, 12)
  add(metal, pole.rotateZ(Math.PI / 2).translate(0, 116, 8), brass)
  for (const s of [-1, 1]) {
    box(s * 60.5, 116, 4, 1.13, 0.8, 8, brass, metal)
    bead(s * 63.6, 116, 8, 1.62)
    for (const x of [61.9, 65.2]) bead(s * x, 116, 8, 0.82, brass)
    for (let i = 0; i <= 7; i++) {
      const ring = new T.TorusGeometry(1.12, 0.205, 6, 14)
      add(metal, ring.rotateY(Math.PI / 2).translate(s * (25 + 5 * i), 116, 8), gilt)
    }
    const { cloth, hem, edge } = curtain(s)
    velvet.push(cloth)
    cord(edge, 0.185)
    cord(hem, 0.16)

    // Double ropes draw the fabric into a narrow waist. Two weighted tassels
    // hang free on the window side of each gathered panel.
    for (const i of [0, 1]) {
      const y = 45 + i * 1.05
      const p = (x, h, z) => new T.Vector3(s * x, h, z)
      cord(
        [p(46, y, 6), p(43, y, 8), p(44, y, 10.5), p(51, y + 0.5, 11.7), p(58.5, y + 2, 10), p(60, y + 3, 4)],
        0.46,
        i ? gilt : brass
      )
      const x = 43 + i * 2.17,
        bottom = 34 + i * 3.2
      cord([p(44, 45, 10.5), p(x, 42, 11.68), p(x, bottom, 12)], 0.23)
      bead(s * x, bottom, 12, 0.9)
      const skirt = new T.CylinderGeometry(0.46, 1.31, 5.3, 32)
      const pos = skirt.attributes.position
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k), z = pos.getZ(k)
        const flute = 0.88 + 0.12 * Math.cos(16 * Math.atan2(x, z))
        pos.setXYZ(k, x * flute, pos.getY(k), z * flute)
      }
      skirt.computeVertexNormals()
      add(metal, skirt.translate(s * x, bottom - 3, 12), brass)
      bead(s * x, bottom - 1.2, 12, 0.7)
    }
    bead(s * 44, 45.6, 10.9, 1.25)
  }
  batch(wood, new T.MeshStandardMaterial({ roughness: 0.42 }))
  batch(metal, new T.MeshStandardMaterial({ metalness: 0.72, roughness: 0.35 }))
  batch(
    velvet,
    new T.MeshPhysicalMaterial({
      side: T.DoubleSide,
      roughness: 0.92,
      sheen: 0.38,
      sheenRoughness: 0.66,
      sheenColor: 0xde5167,
    })
  )
  return group
}

function curtain(side) {
  const pos = [],
    colors = [],
    indices = [],
    edge = [],
    hem = []
  const columns = 84,
    rows = 36
  const dye = new T.Color(0xb6172b)
  for (let j = 0; j <= rows; j++) {
    const v = j / rows
    const h = T.MathUtils.lerp(1.34, 115, v)
    const above = Math.max(0, (h - 46) / 69)
    const below = Math.max(0, (46 - h) / 44.66)
    const inner = 44 - 19 * above ** 1.83 - 10 * below ** 1.5
    const outer = 58 + 2 * above + 7 * below ** 1.64
    for (let i = 0; i <= columns; i++) {
      const u = i / columns
      // Seven deep pleats pulled towards the tieback, then pooling at the hem.
      const drift = Math.sin(17 * u + h * 0.08 + side) + 0.41 * Math.sin(h * 0.19 - 9 * u)
      const phase = tau * 7 * u + (1 - v ** 13) * (drift + 0.22 * Math.sin(35 * u + side))
      const fold = Math.cos(phase)
      const gather = 1 + 0.19 * Math.sin(tau * 3 * u + 0.035 * h) + 0.08 * Math.sin(side * 0.32 * h + 11 * u)
      const depth = (1.28 + above + 1.67 * below) * (1 - v ** 22) * gather
      const x = side * T.MathUtils.lerp(inner, outer, u)
      const y = h + below ** 7 * (0.64 * fold + 0.54 * Math.sin(tau * 3 * u)) - v ** 12 * 0.8 * (1 - fold)
      const z = 8 + depth * (fold + 0.17 * Math.sin(phase * 2) + 0.16 * Math.sin(h * 0.16 + 9 * u))
      const cuff = 1 - 0.56 * Math.exp(-0.08 * (h - 45 - 1.6 * u) ** 2)
      const light = (0.12 + 0.91 * (0.5 + 0.5 * fold) ** 1.58) * (1 - 0.46 * below ** 3 - 0.23 * above ** 4) * cuff
      pos.push(x, y, z)
      colors.push(dye.r * light, dye.g * light, dye.b * light + 0.023 * (1 - u) ** 8)
      if (i === 0) edge.push(new T.Vector3(x, y, z + 0.12))
      if (j === 0) hem.push(new T.Vector3(x, y, z + 0.12))
      if (!i || !j) continue
      const a = pos.length / 3 - 1,
        b = a - columns - 1
      if (side > 0) indices.push(b - 1, b, a, a, a - 1, b - 1)
      else indices.push(b, b - 1, a, a - 1, a, b - 1)
    }
  }
  const cloth = new T.BufferGeometry()
  cloth.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  cloth.setIndex(indices)
  cloth.computeVertexNormals()
  return { cloth, hem, edge }
}
