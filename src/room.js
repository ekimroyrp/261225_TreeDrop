import * as THREE from 'three/webgpu'
import { winter } from './winter.js'
import { createDrapery } from './drapery.js'
import { createFurniture } from './furniture.js'
import { createHearth, library } from './hearth.js'

const half = 105
const height = 135
const tau = Math.PI * 2
const hearth = 42

// The course never reaches the walls. Bake the distant details and pools of
// light at room scale, then add real depth to the trim, hearth and parcels.
function texture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function gradient(ctx, x, y, u, v, colors) {
  const fill = ctx.createLinearGradient(x, y, u, v)
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color))
  return fill
}

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fillStyle = color
  ctx.fill()
}

function halo(ctx, x, y, rx, ry, rgb, alpha) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, rgb)
  glow.addColorStop(0.36, rgb + '83')
  glow.addColorStop(1, rgb + '00')
  ctx.globalAlpha *= alpha
  rect(ctx, -1, -1, 2, 2, glow)
  ctx.restore()
}

function lamp(ctx, x, y, size) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  halo(ctx, x, y, size * 12, size * 12, '#ff730b', 0.56)
  halo(ctx, x, y, size * 3, size * 3, '#ffa434', 0.88)
  disc(ctx, x, y, size, '#fff5b3')
  ctx.restore()
}

function panel(ctx, x, y, w, h, colors) {
  colors.forEach((color, i) => {
    const offset = i * 0.42
    ctx.strokeStyle = color
    ctx.lineWidth = 0.48
    ctx.strokeRect(x + offset, y + offset, w - 2 * offset, h - 2 * offset)
  })
}

function lampString(ctx, x, y, width, sag, random) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x + width / 2, y - sag * 2, x + width, y)
  ctx.lineWidth = 0.2
  ctx.strokeStyle = '#130f0c'
  ctx.stroke()
  for (let i = 0; i < width; i += 3.5) {
    const t = i / width
    lamp(ctx, x + i, y - 4 * t * (1 - t) * sag - 0.2, 0.24 + random() * 0.22)
  }
}

function wainscot(ctx, random) {
  rect(ctx, -105, 0, 210, height, gradient(ctx, 0, 20, 0, 130, ['#10201c', '#203b30', '#14312a', '#091918']))
  for (let x = -105; x < 105; x += 1.5) {
    rect(ctx, x, 25, 0.48, 104, '#04131021')
    rect(ctx, x + 0.48, 25, 0.1, 104, '#ddba6d16')
  }
  rect(ctx, -105, 0, 210, 25, gradient(ctx, 0, 0, 0, 25, ['#170e0a', '#49281b', '#331e15', '#180e0a']))
  for (let x = -105; x < 104; x += 21) {
    panel(ctx, x + 1, 2, 19, 20.8, ['#0e0907', '#7a4a26', '#25140d', '#21120c'])
    panel(ctx, x + 1, 29, 19, 94, ['#05140e', '#96723c', '#10231c'])
    panel(ctx, x + 2.9, 31, 15.2, 90, ['#12352a', '#304433'])
  }
  for (const x of [-70, 0, 70]) {
    lampString(ctx, x - 35, 125, 70, 8 + random() * 3, random)
  }
  rect(
    ctx,
    -105,
    0,
    210,
    height,
    gradient(ctx, -105, 0, 105, 0, ['#000908aa', '#00090800', '#00090800', '#00090800', '#000908aa'])
  )
}

function sconce(ctx, x) {
  halo(ctx, x, 70, 25, 48, '#ff9627', 0.28)
  halo(ctx, x, 76, 15, 31, '#ffb55a', 0.32)
  const brass = gradient(ctx, x - 2, 0, x + 2, 0, ['#45210d', '#ffdc7d', '#7a3916'])
  rect(ctx, x - 0.4, 49, 0.8, 13, brass)
  disc(ctx, x, 57, 1.5, brass)
  rect(ctx, x - 2, 61.7, 4, 0.6, brass)
  rect(ctx, x - 0.9, 62, 1.8, 7, '#f9c684')
  lamp(ctx, x, 70, 1.25)
  halo(ctx, x, 70, 6, 7, '#fff5b7', 0.62)
}

function openWindow(wall, map) {
  const edges = [-315, -61, 29, 315]
  const levels = [0, 26, 110, height]
  const positions = [], uv = [], indices = []
  for (const [row, y] of levels.entries()) {
    for (const [col, x] of edges.entries()) {
      const n = positions.length / 3
      positions.push(x, y, 0)
      uv.push(0.5 + x / 210, y / height)
      if (row && col && !(row === 2 && col === 2)) indices.push(n - 5, n - 4, n, n - 5, n, n - 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  map.wrapS = THREE.MirroredRepeatWrapping
  addMesh(wall, geometry, new THREE.MeshBasicMaterial({ map, fog: false }))
  createDrapery(wall)
}

function hardwood(ctx, random, parcels) {
  // Wood grain runs across staggered planks. Specular streaks are painted
  // into the finish to keep the window and hearth light at a fixed location.
  rect(ctx, -105, -105, 210, 210, '#160a06')
  for (let z = -105; z < half; z += 5) {
    for (let x = -105 - random() * 32; x < half;) {
      const w = 29 + random() * 25
      const light = 16 + random() * 8
      const oak = (l) => 'hsl(21,53%,' + l + '%)'
      rect(
        ctx,
        x,
        z,
        w - 0.1,
        4.9,
        gradient(ctx, x, z, x, z + 5, [
          oak(light - 5),
          oak(light),
          oak(light + 2),
          oak(light - 1),
          oak(light + 4),
        ])
      )
      for (let i = 0; i < 54; i++) {
        const k = z + random() * 4.8
        ctx.beginPath()
        ctx.moveTo(x, k)
        ctx.bezierCurveTo(x + w * 0.35, k - random(), x + w * 0.64, k + random(), x + w, k)
        ctx.lineWidth = 0.035 + random() * 0.1
        ctx.strokeStyle = i % 3 === 0 ? '#ffcd831a' : '#1f040422'
        ctx.stroke()
      }
      x += w
    }
  }
  ctx.globalCompositeOperation = 'lighter'
  halo(ctx, hearth, -95, 51, 73, '#f6610c', 0.64)
  halo(ctx, hearth, -99, 28, 52, '#ffb440', 0.57)
  for (const sign of [-1, 1]) {
    halo(ctx, sign * 98, -sign * 16, 47, 76, '#487bb8', 0.45)
    for (let i = -3; i <= 3; i++) {
      halo(ctx, sign * 90, i * 10 - sign * 16, 35, 6, '#86aee9', 0.18)
    }
  }
  for (let i = 0; i < 130; i++) {
    const angle = tau * random()
    const r = 32 + random() * 26
    halo(ctx, Math.cos(angle) * r, Math.sin(angle) * r, 11, 5, '#e37923', random() * 0.21)
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.scale(1, 0.95)
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 63)
  shade.addColorStop(0, '#0e0502f0')
  shade.addColorStop(0.6, '#0e0502ba')
  shade.addColorStop(0.78, '#1909036a')
  shade.addColorStop(1, '#19090300')
  disc(ctx, 0, 0, 63, shade)
  ctx.restore()
  // Scalloped woven border on the circular skirt.
  disc(ctx, 0, 0, 35, '#1b0907')
  disc(ctx, 0, 0, 34.5, '#6e0e20')
  for (const r of [24, 25, 25.8, 32.5, 33.5, 34.3]) {
    ctx.strokeStyle = r === 25 ? '#173729' : '#d1a65b'
    ctx.lineWidth = r === 25 ? 1.4 : 0.28
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, tau)
    ctx.stroke()
  }
  for (let i = 0; i < 36; i++) {
    ctx.rotate(tau / 36)
    ctx.save()
    ctx.translate(0, 29)
    ctx.rotate(Math.PI / 4)
    panel(ctx, -1.75, -1.75, 3.5, 3.5, ['#c58d51', '#0e3221', '#eed5a3'])
    ctx.restore()
    disc(ctx, 2.51, 29, 0.37, '#b57939')
  }
  halo(ctx, 0, 0, 39, 39, '#100805', 0.9)
  for (const { x, z, size, yaw } of parcels) {
    ctx.save()
    ctx.translate(x, z)
    ctx.rotate(-yaw)
    for (let i = 0; i < 18; i++) {
      const margin = i * 0.07
      rect(
        ctx,
        -size / 2 - margin,
        -size * 0.42 - margin,
        size + 2 * margin,
        size * 0.84 + 2 * margin,
        '#05010216'
      )
    }
    ctx.restore()
  }
}

function addMesh(parent, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material)
  parent.add(mesh)
  return mesh
}

// Extend the room on the dolly side only. Each of the three X strips has
// six indices. The near extension disappears with its window wall in view.
function backdrop(parent, map, horizontal, glossy = false) {
  const w = 6 * half,
    h = horizontal ? w : height
  map.wrapS = THREE.MirroredRepeatWrapping
  map.repeat.x = 3
  map.offset.x = -1
  if (horizontal) {
    map.wrapT = THREE.MirroredRepeatWrapping
    map.repeat.y = 3
    map.offset.y = -1
  }
  const surface = glossy
    ? new THREE.MeshStandardMaterial({ map, roughness: 0.52 })
    : new THREE.MeshBasicMaterial({ map, fog: false })
  const geometry = new THREE.PlaneGeometry(w, h, 3, 1)
  const surfaceMesh = addMesh(parent, geometry, surface)
  const facing = Math.cos(parent.rotation.y)
  surfaceMesh.onBeforeRender = (renderer, scene, camera) => {
    const x = camera.position.x * facing
    geometry.setDrawRange(x <= 4 - half ? 0 : 6, Math.abs(x) >= half - 4 ? 12 : 6)
  }
  return surfaceMesh
}

function blockBatch(parent, blocks, material, geometry = new THREE.BoxGeometry()) {
  const mesh = new THREE.InstancedMesh(geometry, material, blocks.length)
  const tmp = new THREE.Object3D()
  const color = new THREE.Color()
  blocks.forEach(([x, y, z, w, h, d, tint, yaw = 0], i) => {
    tmp.position.set(x, y, z)
    tmp.scale.set(w, h, d)
    tmp.rotation.y = yaw
    tmp.updateMatrix()
    mesh.setMatrixAt(i, tmp.matrix)
    mesh.setColorAt(i, color.set(tint))
  })
  parent.add(mesh)
  return mesh
}

function presents(parent, random) {
  const paper = [0x990c1c, 0x135034, 0xc68b4d, 0x821729, 0x243f51, 0xead7ad]
  const boxes = [],
    bows = [],
    parcels = []
  // The final crossing dips through the skirt. Tuck one parcel inside its
  // entrance and spread the two flanking its exit toward the outer border.
  const radii = [29, 23, 18.6, 23, 18.6, 12, 18.6, 23, 18.6, 23, 18.6, 23, 18.6, 23, 18.6, 32]
  for (const [i, r] of radii.entries()) {
    const angle = (i * tau) / radii.length + 0.17
    const x = r * Math.cos(angle),
      z = r * Math.sin(angle)
    const size = 4.8 + random() * 3.1
    const h = size * (0.5 + random() * 0.63)
    const depth = size * 0.84
    const yaw = -angle + random() - 0.5
    const wrap = paper[i % paper.length]
    const ribbon = [0xedb547, 0xffd888, 0xa91922][i % 3]
    parcels.push({ x, z, size, yaw })
    boxes.push(
      [x, h / 2, z, size, h, depth, wrap, yaw],
      [x, h - 0.36, z, size + 0.18, 0.74, depth + 0.18, wrap, yaw],
      [x, h / 2, z, size + 0.23, h + 0.08, size * 0.14, ribbon, yaw],
      [x, h / 2, z, size * 0.14, h + 0.11, depth + 0.23, ribbon, yaw]
    )
    const loop = size * 0.12
    for (const sign of [-1, 1]) {
      bows.push([
        x + sign * Math.cos(yaw) * loop,
        h + loop * 0.6,
        z - sign * Math.sin(yaw) * loop,
        loop,
        loop * 0.61,
        loop * 1.7,
        ribbon,
        yaw,
      ])
    }
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.47, metalness: 0.28 })
  const gifts = new THREE.Group()
  gifts.name = 'Floor presents'
  parent.add(gifts)
  const batches = [
    blockBatch(gifts, boxes, material),
    blockBatch(gifts, bows, material, new THREE.TorusGeometry(1, 0.27, 6, 14)),
  ]
  const layout = batches.map((mesh) => mesh.instanceMatrix.array.slice())
  // A fall can end inside a gift. Move the entire parcel out of the
  // impact shot, including its ribbon and bow, then restore it on retry.
  const hidden = new THREE.Matrix4().makeTranslation(0, -20, 0)
  function frameImpact(point) {
    batches.forEach((mesh, batch) => {
      mesh.instanceMatrix.array.set(layout[batch])
      const parts = mesh.count / parcels.length
      if (point) parcels.forEach(({ x, z, size }, i) => {
        if (Math.hypot(x - point.x, z - point.z) > size * 0.66 + 5.5) return
        for (let j = 0; j < parts; j++) mesh.setMatrixAt(i * parts + j, hidden)
      })
      mesh.instanceMatrix.needsUpdate = true
    })
  }
  return { parcels, frameImpact }
}

function buildWall(root, angle, map, material, type) {
  const wall = new THREE.Group()
  wall.rotation.y = angle
  wall.position.set(-half * Math.sin(angle), 0, -half * Math.cos(angle))
  root.add(wall)
  const walnut = 0x4a2a1d,
    gold = 0xb18449
  const width = type === 'window' ? 630 : 2 * half
  const blocks = [
    [0, 1.1, 0.65, width, 2.2, 1.3, walnut],
    [0, 128, 0.9, width, 2.7, 1.8, walnut],
    [0, 127.4, 1.85, width, 0.33, 0.18, gold],
    [0, 132, 1.5, width, 5.4, 3, walnut],
    [0, 130.6, 3, width, 0.6, 0.3, gold],
  ]
  if (type === 'window') {
    openWindow(wall, map)
  } else {
    backdrop(wall, map, false).position.y = height / 2
    blockBatch(wall, library(-51, type === 'mantel' ? 351 : 124), material)
    if (type === 'library') blockBatch(wall, library(51, 993), material)
  }
  blockBatch(wall, blocks, material)
  return wall
}

export function createRoom(scene, mark) {
  let seed = 2512
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Allocate the background only once. Small screens need less than half
  // the texture memory, even after switching from portrait to landscape.
  const compact = Math.max(innerWidth, innerHeight) <= 960
  const wallPixels = compact ? 64 : 96
  const floorPixels = compact ? 1280 : 2048
  const ceilingPixels = compact ? 512 : 768
  const root = new THREE.Group()
  root.name = 'Christmas Eve'
  scene.add(root)
  const trim = new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0.15 })
  const maps = new Map()
  const walls = ['mantel', 'window', 'library', 'window'].map((type, index) => {
    if (!maps.has(type)) {
      maps.set(
        type,
        texture(16 * wallPixels, 10 * wallPixels, (ctx, w, h) => {
          ctx.setTransform(w / 210, 0, 0, -h / height, w / 2, h)
          wainscot(ctx, random)
          if (type === 'window') {
            halo(ctx, -16, 68, 95, 84, '#73a1cd', 0.31)
            halo(ctx, -16, 24, 65, 10, '#060909', 0.85)
            for (const x of [-72, 40]) halo(ctx, x, 55, 21, 95, '#030608', 0.84)
            sconce(ctx, 73.5)
          } else {
            if (type === 'mantel') {
              halo(ctx, hearth, 33, 85, 89, '#ef8323', 0.36)
              halo(ctx, hearth, 77, 31, 31, '#da8b38', 0.31)
              sconce(ctx, -4)
              sconce(ctx, 94)
            } else {
              sconce(ctx, 0)
            }
          }
        })
      )
    }
    return buildWall(root, (index * Math.PI) / 2, maps.get(type), trim, type)
  })
  const flicker = createHearth(walls[0], hearth, mark)
  const weather = winter([walls[1], walls[3]])
  createFurniture(root)
  const { parcels, frameImpact } = presents(root, random)
  const floor = texture(floorPixels, floorPixels, (ctx, w, h) => {
    ctx.setTransform(w / 210, 0, 0, h / 210, w / 2, h / 2)
    hardwood(ctx, random, parcels)
  })
  backdrop(root, floor, true, true).rotation.x = -Math.PI / 2
  const ceilingMap = texture(ceilingPixels, ceilingPixels, (ctx, w, h) => {
    ctx.scale(w / 210, h / 210)
    rect(ctx, 0, 0, 210, 210, '#251912')
    for (let x = 0; x < 210; x += 35) {
      for (let y = 0; y < 210; y += 35) {
        panel(ctx, x + 1.5, y + 1.5, 32, 32, ['#4a3020', '#1b110c', '#624132', '#100c09'])
      }
    }
    halo(ctx, 105, 105, 82, 82, '#ff9d2b', 0.13)
  })
  const ceiling = backdrop(root, ceilingMap, true)
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.y = height
  return {
    frameImpact,
    update(camera, time, quality) {
      // The dolly enters through the library. Keep that wall hidden until
      // the camera clears the front of the bookcases (11.5 units deep).
      for (const wall of walls) {
        const clearance = wall === walls[2] ? 12 : 4
        wall.visible = wall.position.dot(camera.position) < half * (half - clearance)
      }
      if (walls[0].visible) flicker(time)
      weather(camera, time, quality)
    },
    dispose() {
      root.removeFromParent()
      const materials = new Set()
      const textures = new Set()
      root.traverse((obj) => {
        if (!obj.isMesh) return
        if (obj.isInstancedMesh) obj.dispose()
        obj.geometry.dispose()
        materials.add(obj.material)
        if (obj.material.map) textures.add(obj.material.map)
      })
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}
