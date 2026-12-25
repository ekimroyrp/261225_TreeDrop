import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { gingerPhase, obstacleX, smoothstep } from './course.js'

function cookieShape() {
  const side = new T.Path()
  side.moveTo(0, 1.64)
  side.bezierCurveTo(0.35, 1.64, 0.46, 1.25, 0.216, 1.047)
  side.bezierCurveTo(0.17, 1, 0.28, 1.01, 0.54, 1.09)
  side.bezierCurveTo(0.732, 1.15, 0.807, 0.874, 0.6, 0.813)
  side.lineTo(0.336, 0.736)
  side.bezierCurveTo(0.202, 0.698, 0.239, 0.602, 0.441, 0.282)
  side.bezierCurveTo(0.566, 0.081, 0.29, -0.038, 0.192, 0.129)
  side.bezierCurveTo(0.092, 0.3, 0.06, 0.368, 0, 0.368)
  const half = side.getPoints(9)
  return new T.Shape([...half, ...half.slice(1, -1).reverse().map(({ x, y }) => new T.Vector2(-x, y))])
}

function biscuit(outline) {
  const geometry = new T.ExtrudeGeometry(outline, {
    depth: 0.1,
    bevelSize: 0.055,
    bevelThickness: 0.05,
    bevelSegments: 3,
  }).translate(0, 0, -0.05)
  // Toast the edges of the cutter and scatter tiny flecks of dark spice.
  const pos = geometry.attributes.position
  const shades = []
  for (let i = 0; i < pos.count; i++) {
    const t = smoothstep(Math.abs(pos.getZ(i)), 0.05, 0.1)
    shades.push(0.45 + 0.55 * t, 0.26 + 0.74 * t, 0.19 + 0.81 * t)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  const crumbs = new Uint8Array(192 * 192 * 4)
  let seed = 414
  for (let i = 0; i < crumbs.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const value = seed / 4294967296
    const grain = value < 0.055 ? 0.52 : 0.76 + 0.41 * value
    crumbs[i] = 198 * grain
    crumbs[i + 1] = 101 * grain
    crumbs[i + 2] = 41 * grain
    crumbs[i + 3] = 255
  }
  const map = new T.DataTexture(crumbs, 192, 192)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.88 }))
}

function decorate(outline) {
  const parts = []
  const sugar = 0xfffae5
  function add(geometry, color) {
    const tint = new T.Color(color)
    const count = geometry.attributes.position.count
    const colors = new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b)
    parts.push(geometry.setAttribute('color', colors))
  }
  function candy(x, y, z, w, h, color, turn = 0) {
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, w * 0.57).rotateZ(turn).translate(x, y, z), color)
  }
  function pipe(points, radius, closed = false) {
    const path = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0.104)), closed)
    add(new T.TubeGeometry(path, closed ? 160 : 20, radius, 6, closed), sugar)
  }
  pipe(outline.getPoints().map(({ x, y }) => [x, y]), 0.017, true)
  pipe([[-0.104, 1.242], [0, 1.183], [0.104, 1.242]], 0.021)
  for (const s of [-1, 1]) {
    candy(s * 0.121, 1.365, 0.103, 0.041, 0.05, 0x2a0904)
    candy(s * 0.121 - 0.009, 1.38, 0.125, 0.011, 0.011, sugar)
    candy(s * 0.201, 1.258, 0.1, 0.047, 0.034, 0xff6351)
    candy(s * 0.096, 0.982, 0.117, 0.089, 0.066, 0xc80519, s * 0.45)
    pipe(
      [[s * 0.44, 1.06], [s * 0.423, 0.983], [s * 0.508, 0.922], [s * 0.47, 0.856], [s * 0.53, 0.79]],
      0.021
    )
    pipe(
      [[s * 0.154, 0.2], [s * 0.237, 0.221], [s * 0.25, 0.308], [s * 0.345, 0.299], [s * 0.392, 0.362]],
      0.021
    )
  }
  candy(0, 0.982, 0.152, 0.056, 0.057, 0xf61b22)
  candy(0, 0.765, 0.106, 0.067, 0.067, 0x009e5b)
  candy(0, 0.554, 0.106, 0.067, 0.067, 0xe70d19)
  const geometry = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.29 }))
}

function shadow() {
  const image = document.createElement('canvas')
  image.width = image.height = 64
  const ctx = image.getContext('2d')
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#2b0d02d9')
  gradient.addColorStop(1, '#2b0d0200')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  const map = new T.CanvasTexture(image)
  map.colorSpace = T.SRGBColorSpace
  const shape = new T.PlaneGeometry(1.8, 0.85).rotateX(-Math.PI / 2).translate(0, 0.025, 0)
  return new T.Mesh(shape, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
}

export function createGingerbread(scene, course) {
  const outline = cookieShape()
  const parts = [biscuit(outline), decorate(outline), shadow()]
  const cookies = course.obstacles
    .filter((o) => o.gingerbread)
    .map((o) => {
      const frame = course.sample(o.d)
      const root = new T.Group(),
        cookie = new T.Group(),
        contact = parts[2].clone()
      root.quaternion.setFromRotationMatrix(
        new T.Matrix4().makeBasis(frame.right, frame.up, frame.forward.clone().negate())
      )
      cookie.add(parts[0].clone(), parts[1].clone())
      for (const mesh of cookie.children) mesh.position.y = -0.8
      root.add(cookie, contact)
      scene.add(root)
      return { o, frame, root, cookie, contact }
    })
  function update(race) {
    for (const { o, frame, root, cookie, contact } of cookies) {
      const distance = o.d - race.d
      root.visible = distance > -4 && distance < 74
      if (!root.visible) continue
      const t = gingerPhase(o, race.elapsed)
      const step = Math.sin(t * 5)
      const tilt = step * 0.126 - 0.068 * Math.cos(t)
      root.position.copy(frame.p).addScaledVector(frame.right, obstacleX(o, race.elapsed))
      // A hit tips the biscuit over its heels, keeping the chase camera clear.
      const fall = race.hitObstacle === o ? (1 - smoothstep(distance, -0.3, 0.45)) * Math.PI * 0.5 : 0
      const upright = Math.cos(fall),
        flat = Math.sin(fall)
      const bounce = 0.31 * Math.abs(tilt) + 0.061 * (1 - step * step)
      cookie.rotation.set(-fall, 0.19 * Math.cos(t) * upright, tilt * upright)
      cookie.position.y = (0.8 + bounce) * upright + 0.11 * flat
      cookie.position.z = contact.position.z = -0.8 * flat
      contact.scale.z = 1 + 1.95 * flat
    }
  }
  function dispose() {
    for (const { root } of cookies) root.removeFromParent()
    for (const { geometry, material } of parts) {
      geometry.dispose()
      material.map?.dispose()
      material.dispose()
    }
  }
  return { update, dispose }
}
