import { Vector3, MathUtils } from 'three/webgpu'

export const RADIUS = 0.43
export const { clamp, lerp, smoothstep } = MathUtils
const TAU = Math.PI * 2
const vertical = new Vector3(0, 1, 0)
const turns = 7.25
const extent = 7200
const loops = [1220, 2980, 4670, 6260]
const spread = 3.38

export const gingerPhase = (o, elapsed) => elapsed * 1.85 + o.d * 0.17

// Both the cookie's animation and the contact test use the race clock.
export function obstacleX(o, elapsed) {
  return o.gingerbread ? o.x + 2.58 * Math.sin(gingerPhase(o, elapsed)) : o.x
}

// Spiral and loop centers are first laid out in tree space. The distance table
// then gives the physics, camera and track builder the same arc-length scale.
function buildPath() {
  const path = [],
    loopRanges = []
  let length = 0
  function push(p, side, bank, loop = false) {
    if (path.length) length += path.at(-1).p.distanceTo(p)
    path.push({ p, side, bank, loop, s: length })
  }
  for (let i = 0; i <= extent; ++i) {
    const t = i / extent,
      a = t * TAU * turns + 0.56
    const u = a * 2.17,
      v = a * 3.42
    const y = 89 - 86.75 * t + 0.55 * Math.sin(u) + 0.18 * Math.sin(v)
    let r = (108 - y) * 0.415 + 3.4 + 3.2 * Math.sin(u) - 1.1 * Math.sin(v)
    const out = new Vector3(Math.sin(a), 0, Math.cos(a))
    const tangent = new Vector3(Math.cos(a), 0, -Math.sin(a))
    const center = new Vector3(0, y, 0)
    const near = loops.find((j) => Math.abs(i - j) <= 135)
    const bank = 0.13 + 0.135 * Math.sin(u) - 0.055 * Math.cos(v)
    if (near) {
      // Spread the two feet of each loop across the track so they never overlap.
      const k = 1 - smoothstep(Math.abs(i - near), 0, 135)
      const a0 = (near / extent) * TAU * turns + 0.56
      const y0 = 89 - (86.75 * near) / extent + 0.55 * Math.sin(a0 * 2.17) + 0.18 * Math.sin(a0 * 3.42)
      const r0 = (108 - y0) * 0.415 + 3.4 + 3.2 * Math.sin(a0 * 2.17) - 1.1 * Math.sin(a0 * 3.42)
      r = lerp(r, r0 + spread * (i <= near ? -1 : 1), k)
      center.y = lerp(y, y0, k)
      push(center.addScaledVector(out, r), out, bank * (1 - k))
      if (i === near) {
        const start = length
        const radius = 5.15 + 0.15 * loops.indexOf(near)
        for (let j = 1; j <= 230; j++) {
          const f = j / 230,
            b = TAU * f
          const p = center
            .clone()
            .addScaledVector(tangent, radius * Math.sin(b))
            .addScaledVector(out, spread * 2 * smoothstep(f, 0, 1))
          p.y += radius * (1 - Math.cos(b))
          push(p, out, 0, true)
        }
        loopRanges.push({ start, end: length })
      }
    } else push(center.addScaledVector(out, r), out, bank)
  }
  return { path, length, loopRanges }
}

// Each crest is specified by center, half span and elevation along the flat
// layout. Vary the spans so a shallow climb can feed a much steeper plunge.
const hills = [
  [14, 13, 2.1],
  [61, 14, 3.5],
  [99, 14, 2.7],
  [179, 17, -2.35],
  [207, 15, 3.4],
  [264, 19, 3.6],
  [332, 15, 3.95],
  [380, 17, 3.15],
  [470, 21, 4.7],
  [541, 22, 3.4],
  [615, 13, 1.95],
  [662, 14, -2.85],
  [707, 16, 3.5],
  [746, 15, 2.45],
  [851, 13, 2.5],
  [894, 17, -2.55],
  [970, 13, 2.7],
  [1014, 15, 3.6],
  [1068, 18, -2.5],
  [1101, 19, 4.8],
  [1162, 20, 4.1],
  [1279, 20, 4.5],
  [1332, 17, -2.2],
  [1410, 17, 3.45],
  [1463, 17, 3.6],
]

// Center, approach length and inward travel measured on the original spiral.
// Carry the portals and gameplay markers through the same distance remapping.
const dives = [
  [59, 19, 5.3],
  [193, 31, 9.7],
  [331, 28, 9.3],
  [610, 37, 12],
  [848, 30, 11.8],
  [1067, 53, 16],
  [1435, 41, 14],
]

function shapePath(path, markers) {
  let length = 0
  const stations = markers.sort((a, b) => a.s - b.s)
  let index = 0,
    previous = 0
  for (let i = 0; i < path.length; i++) {
    const node = path[i],
      old = node.s
    for (const [center, span, h] of hills) {
      const t = Math.abs(old - center) / span
      if (t < 1) node.p.y += h * 0.5 * (1 + Math.cos(Math.PI * t))
    }
    for (const [center, span, depth] of dives) {
      const t = Math.abs(old - center) / span
      if (t >= 1) continue
      const r = Math.hypot(node.p.x, node.p.z)
      const scale = 1 - (depth / r) * 0.5 * (1 + Math.cos(Math.PI * t))
      node.p.x *= scale
      node.p.z *= scale
    }
    if (i) length += node.p.distanceTo(path[i - 1].p)
    node.s = length
    // Carry events with the surface when the hills add riding distance.
    while (index < stations.length && stations[index].s <= old) {
      const { object, key, s } = stations[index++]
      object[key] = i ? lerp(path[i - 1].s, length, (s - previous) / (old - previous)) : 0
    }
    previous = old
  }
  for (let i = 0; i < path.length; i++) {
    const frame = path[i]
    frame.forward = path[Math.min(i + 1, path.length - 1)].p
      .clone()
      .sub(path[Math.max(0, i - 1)].p)
      .normalize()
    const side = frame.loop ? frame.side.clone() : frame.forward.clone().cross(vertical)
    frame.right = side
      .addScaledVector(frame.forward, -side.dot(frame.forward))
      .normalize()
      .applyAxisAngle(frame.forward, -frame.bank)
    frame.up = frame.right.clone().cross(frame.forward)
  }
  return length
}

export function createCourse() {
  const { path, length: flatLength, loopRanges } = buildPath()
  const gaps = [],
    rings = [],
    obstacles = [],
    checkpoints = [0]
  // A repeatable rhythm, with a recovery straight before and after each loop.
  const sections = [0, ...loopRanges.map((l) => l.end)]
  sections.forEach((start, i) => {
    const end = loopRanges[i]?.start ?? flatLength - 12
    const span = end - start
    if (i) checkpoints.push(start + 7)
    let d = start + (i ? 28 : 37)
    let n = 0
    while (d < end - 19) {
      const room = end - d
      if (n === 1 && room > 81) {
        rings.push({ d, end: d + 52, x: 1.2 })
        d += 81
      } else if ((n + i) % 3 === 0 || n === 2) {
        gaps.push({ d, end: d + 3.15 + (i % 3) * 0.36 })
        d += 42
      } else {
        const x = (n + i) % 2 ? -1.12 : 1.12
        obstacles.push({ d, x })
        if (room > 47 && i > 0) {
          obstacles.push({ d: d + 9, x: -x }, { d: d + 19, x: 0, gingerbread: true })
        } else obstacles.push({ d: d + 9, x: 0, gingerbread: true })
        d += 49
      }
      n++
    }
    if (span > 210) {
      const target = start + span * 0.56
      const safe = [...gaps, ...obstacles, ...rings].flatMap((e) => [e.d, e.end ?? e.d])
      let s = target
      while (
        s < end - 28 &&
        (safe.some((v) => Math.abs(v - s) < 13) || rings.some((r) => s > r.d && s < r.end))
      )
        s += 2
      // The center of the third section runs over a one-ball bridge.
      if (i === 2) s += 6
      if (s < end - 28) checkpoints.push(s)
    }
  })
  // Waist sections include two raised curbs outside a single ornament lane.
  const narrows = [59, 106, 330, 385, 492, 617, 704, 846, 970, 1011, 1071, 1158, 1287, 1411, 1469]
  for (const node of path) {
    let wide = 0
    for (const e of obstacles) wide = Math.max(wide, 1 - smoothstep(Math.abs(node.s - e.d), 4, 12))
    const waist = Math.min(...narrows.map((s) => Math.abs(node.s - s)))
    const narrow = 1 - smoothstep(waist, 4, 14)
    const clear = Math.min(
      ...gaps.map((g) => Math.abs(node.s - g.d - 1.8)),
      ...rings.map((r) => Math.abs(node.s - r.d))
    )
    const base = 5.1 + 0.45 * Math.sin(node.s * 0.118)
    node.width = lerp(lerp(base, 1.34, narrow * smoothstep(clear, 8, 13)), 7.85, wide)
  }
  const tunnels = dives.map(([center, span]) => ({ d: center - span * 0.53, end: center + span * 0.53 }))
  const glass = [16, 319, 448, 570, 696, 934, 1115, 1285].map((d) => ({ d, end: d + 14 }))
  const markers = []
  for (const object of [...loopRanges, ...gaps, ...rings, ...obstacles, ...tunnels, ...glass]) {
    for (const key of ['d', 'start', 'end']) if (key in object) markers.push({ object, key, s: object[key] })
  }
  checkpoints.forEach((s, key) => markers.push({ object: checkpoints, key, s }))
  const length = shapePath(path, markers)
  function sample(s) {
    const d = clamp(s, 0, length)
    let a = 0,
      b = path.length - 1
    while (b - a > 1) {
      const mid = (a + b) >> 1
      if (path[mid].s <= d) a = mid
      else b = mid
    }
    const x = path[a],
      y = path[b],
      f = (d - x.s) / (y.s - x.s)
    const forward = x.forward.clone().lerp(y.forward, f).normalize()
    const right = x.right.clone().lerp(y.right, f).normalize()
    const up = right.clone().cross(forward).normalize()
    return {
      p: x.p
        .clone()
        .lerp(y.p, f)
        .addScaledVector(forward, s - d),
      forward,
      right,
      up,
      width: lerp(x.width, y.width, f),
      loop: x.loop || y.loop,
    }
  }
  return { sample, length, loopRanges, gaps, obstacles, rings, checkpoints, tunnels, glass }
}

export function at(frame, side = 0, height = 0, ahead = 0) {
  return frame.p
    .clone()
    .addScaledVector(frame.right, side)
    .addScaledVector(frame.up, height)
    .addScaledVector(frame.forward, ahead)
}

export function shortcut(course, ring, d) {
  const frame = course.sample(d)
  const leave = 1 - smoothstep(d, ring.end - 11, ring.end)
  const rise = smoothstep(d, ring.d, ring.d + 11) * leave
  frame.p = at(frame, (ring.x + smoothstep(d, ring.d, ring.d + 11) * 3.85) * leave, 2.38 * rise)
  frame.width = 3.35
  return frame
}
