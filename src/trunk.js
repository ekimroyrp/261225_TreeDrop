import * as T from 'three/webgpu'

const tau = Math.PI * 2
const stemSides = 72
const radius = (y) => T.MathUtils.lerp(2.1, 0.21, y / 106)

function axis(y) {
  const sway = radius(y) * 0.035
  return new T.Vector3(sway * Math.sin(y * 0.27), y, sway * Math.sin(0.39 * y))
}

// Small fissures in the bark catch the light between the modeled ridges.
function bark() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = 3715
  for (let y = 0; y < size; y++) {
    const v = y * tau / size
    for (let x = 0; x < size; x++) {
      const u = x * tau / size
      const grain = 30 * u + 1.5 * Math.sin(u * 8 + 3 * v) + 0.75 * Math.sin(u * 19 - v * 7)
      const crack = (0.5 + 0.5 * Math.sin(grain)) ** 5
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const value = Math.min(255, 202 - 95 * crack + 24 * Math.sin(grain * 3 + v) + (seed >>> 26))
      const i = (y * size + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = value
      pixels[i + 3] = 255
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function createTrunk(blocked) {
  const positions = [],
    uv = [],
    colors = [],
    indices = []
  const dark = new T.Color(0x251309),
    light = new T.Color(0x975734)
  const tint = new T.Color(),
    p = new T.Vector3()

  // Duplicate the seam vertex to wrap the bark around each limb.
  function ring(center, u, v, r, sides, first, along) {
    const start = positions.length / 3
    const stem = sides === stemSides
    const y = center.y
    for (let i = 0; i <= sides; i++) {
      const index = i % sides
      const a = (tau * index) / sides
      const groove = stem
        ? Math.sin(16 * a + 1.2 * Math.sin(5 * a + y * 0.42) + 0.8 * Math.cos(3 * a - y * 0.56))
        : Math.sin(3 * a + y)
      const grain = 0.6 * Math.sin(index * 17.3 + y * 1.47) + 0.4 * Math.cos(index * 2.19 - y * 2.42)
      const relief = 0.5 + 0.3 * groove + 0.2 * grain
      const size = r * (0.77 + 0.18 * relief)
      const angle = a + 0.06 * Math.sin(0.38 * y) + 0.028 * Math.cos(3 * a + y * 1.12)
      p.copy(center)
        .addScaledVector(u, size * Math.cos(angle))
        .addScaledVector(v, size * Math.sin(angle))
      positions.push(p.x, p.y, p.z)
      uv.push(i / sides, along / 4)
      const shade = stem ? 0.72 + 0.27 * Math.sin(4 * a + 0.86 * y) : 0.63 + 0.29 * Math.sin(angle)
      tint.copy(dark).lerp(light, relief ** 1.8 * shade)
      colors.push(tint.r, tint.g, tint.b)
      if (!first && i < sides) {
        const j = start + i,
          previous = j - sides - 1
        indices.push(previous, previous + 1, j + 1, previous, j + 1, j)
      }
    }
  }

  const z = new T.Vector3(0, 0, 1),
    x = new T.Vector3(1, 0, 0)
  for (let i = 0; i <= 90; i++) {
    const y = (106 * i) / 90
    ring(axis(y), z, x, radius(y), stemSides, i === 0, y)
  }

  // Probe the full sweep before emitting a limb. Taper it to a point at the
  // last free station, so branches end naturally beside the riding corridor.
  function limb(y, a, length, root = false) {
    const start = axis(y)
    const out = new T.Vector3(Math.sin(a), 0, Math.cos(a))
    const across = new T.Vector3(out.z, 0, -out.x)
    const base = radius(y) * (root ? 0.51 : 0.34)
    function point(t) {
      const q = start.clone().addScaledVector(out, length * t)
      q.addScaledVector(across, 0.043 * length * Math.sin(Math.PI * t) * Math.cos(a))
      if (root) q.y = y * (1 - t) ** 3
      else q.y += length * (0.63 * t * (1 - t) - 0.19 * t + 0.035 * Math.sin(a + 7 * t) * t)
      return q
    }
    const steps = Math.ceil(length / (root ? 0.22 : 0.31))
    let stop = 0
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      if (blocked(point(t), base * (1 - t) ** 0.78 + 0.34)) break
      stop = t
    }
    if (stop * length < radius(y) + 0.7) return
    for (let i = 0; i < 8; i++) {
      const t = (stop * i) / 8
      const up = point(t + 0.01)
        .sub(point(t - 0.01))
        .cross(across)
        .normalize()
      ring(point(t), across, up, base * (1 - i / 8) ** 0.78, 8, i === 0, length * t)
    }
    const tip = positions.length / 3
    point(stop).toArray(positions, positions.length)
    uv.push(0.5, length * stop / 4)
    dark.toArray(colors, colors.length)
    for (let i = 0; i < 8; i++) indices.push(tip - 9 + i, tip - 8 + i, tip)
  }
  for (let i = 0; i < 7; i++) limb(2.14, (i * tau) / 7, 5.6 + Math.sin(i * 3.6), true)
  for (let i = 0; i < 76; i++) {
    const y = 7.6 + 5 * Math.floor(i / 4) + 0.62 * Math.sin(7 * i)
    const length = Math.min(14, (107 - y) * 0.42) * (0.89 + 0.11 * Math.sin(2 * i))
    limb(y, i * 2.4, length)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const map = bark()
  return new T.Mesh(geometry, new T.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: 0.031, vertexColors: true, roughness: 0.94,
  }))
}
