import { CubicBezierCurve3, Vector3, MathUtils } from 'three/webgpu'

export const RADIUS = 0.43
export const RAMP_HALF_WIDTH = 0.74
export const RAMP_FLAT = 0.56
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

// Departure, rejoin, signed waypoint radius, yaw from the chord, then
// handle lengths at the spiral and the waypoint as fractions of each leg.
const crossings = [
  [11, 39, 6.1, 0.05, 0.44, 0.32],
  [44, 87, 5.8, 0.02, 0.46, 0.3],
  [159, 223, 8.6, 0.37, 0.4, 0.55],
  [285, 359, 8.6, 0.1, 0.48, 0.32],
  [441, 500, 15, -0.06, 0.48, 0.32],
  [567, 659, 8.2, 0, 0.48, 0.31],
  [669, 726, 13, 0, 0.56, 0.36],
  [816, 872, 12, 0.01, 0.56, 0.36],
  [927, 986, 14, 0.07, 0.56, 0.36],
  [992, 1112, 8.2, 0.03, 0.57, 0.28],
  [1126, 1190, 15, -0.22, 0.56, 0.36],
  [1236, 1300, 19, -0.03, 0.56, 0.38],
  [1363, 1486, -10, 1.2, 0.6, 0.5],
]

// The upper whorls need enough depth to enclose the first two runs.
export function canopyRadius(y) {
  const crown = smoothstep(y, 65, 80) * (1 - smoothstep(y, 87, 105))
  return Math.max(0.2, (108 - y) * 0.415 + 3.5 * crown)
}

// Leave and rejoin tangentially. The two curves share a tangent beside the
// trunk, so the ride can wind either way around it without a sharp corner.
function crossTree(path, start, end, offset, yaw, outer, inner) {
  const first = path.findIndex((n) => n.s >= start)
  const last = path.findIndex((n) => n.s >= end)
  const flat = (i) => path[i].p.clone().setY(0)
  const tangent = (i) => flat(i + 1).sub(flat(i - 1)).normalize()
  const a = flat(first), b = flat(last)
  const direction = b.clone().sub(a).normalize().applyAxisAngle(vertical, yaw)
  const middle = direction.clone().cross(vertical).multiplyScalar(offset)
  function curve(p, q, from, to, startArm, endArm) {
    const span = p.distanceTo(q)
    return new CubicBezierCurve3(
      p,
      p.clone().addScaledVector(from, span * startArm),
      q.clone().addScaledVector(to, -span * endArm),
      q,
    )
  }
  const enter = curve(a, middle, tangent(first), direction, outer, inner)
  const leave = curve(middle, b, direction, tangent(last), inner, outer)
  const split = enter.getLength()
  const length = split + leave.getLength()
  const span = path[last].s - path[first].s
  for (let i = first + 1; i < last; i++) {
    const node = path[i]
    const t = (node.s - path[first].s) / span
    const s = span * t + (length - span) * smoothstep(t, 0, 1)
    const point = s < split ? enter.getPointAt(s / split) : leave.getPointAt((s - split) / leave.getLength())
    node.p.set(point.x, node.p.y, point.z)
  }
  // Bank with the actual bend, including where the track curls back out.
  for (let i = first + 1; i < last; i++) {
    const before = tangent(Math.max(i - 10, first))
    const after = tangent(Math.min(i + 10, last))
    const bend = before.cross(after).y
    const mix = smoothstep(Math.min(path[i].s - start, end - path[i].s), 0, 6)
    path[i].bank = lerp(path[i].bank, clamp(bend * 0.92, -0.32, 0.32), mix)
  }
  return { first, last }
}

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
  const cuts = crossings.map((cut) => crossTree(path, ...cut))
  const glass = [16, 319, 448, 570, 696, 934, 1115, 1285].map((d) => ({ d, end: d + 14 }))
  const markers = []
  for (const object of [...loopRanges, ...gaps, ...rings, ...obstacles, ...glass]) {
    for (const key of ['d', 'start', 'end']) if (key in object) markers.push({ object, key, s: object[key] })
  }
  checkpoints.forEach((s, key) => markers.push({ object: checkpoints, key, s }))
  const length = shapePath(path, markers)
  for (const ring of rings) {
    ring.deckStart = ring.d + 7.5
    ring.deckEnd = ring.end - 7.5
  }
  // The lighting and the branches follow the actual canopy crossings.
  const tunnels = cuts.map(({ first, last }) => {
    const inside = ({ p }) => Math.hypot(p.x, p.z) < canopyRadius(p.y)
    while (first < last && !inside(path[first])) first++
    while (last > first && !inside(path[last])) last--
    return { d: path[first].s, end: path[last].s }
  })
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
  // Only the right lane launches. Leave the middle of the road clear.
  const ramps = rings.map(({ d, x }) => ({ d: d - 8.2, end: d - 4.6, x }))
  const takeoffs = gaps.map(({ d }) => ({ d: d - 4.2, end: d, fullWidth: true }))
  const slopes = [...ramps, ...takeoffs]
  const rampAt = (d) => slopes.find((r) => d >= r.d && d <= r.end)
  return { sample, length, loopRanges, gaps, obstacles, rings, ramps, rampAt, checkpoints, tunnels, glass }
}

// Shared by the riding surface and the mesh, including the sloping shoulders.
export function rampHeight(ramp, d, x) {
  const t = clamp((d - ramp.d) / (ramp.end - ramp.d), 0, 1)
  if (ramp.fullWidth) return 0.6 * t * t
  const shoulder = (RAMP_HALF_WIDTH - Math.abs(x - ramp.x)) / (RAMP_HALF_WIDTH - RAMP_FLAT)
  return 0.62 * t * t * clamp(shoulder, 0, 1)
}

export function rampPitch(ramp, d, height) {
  return d > ramp.d ? Math.atan(2 * height / (d - ramp.d)) : 0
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
