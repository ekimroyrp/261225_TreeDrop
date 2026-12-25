import * as THREE from 'three/webgpu'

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

function nightWindow(ctx, random) {
  const w = 45
  const h = 84
  halo(ctx, 0, 68, 90, 84, '#73a1cd', 0.25)
  ctx.save()
  ctx.beginPath()
  ctx.rect(-w, 26, 2 * w, h)
  ctx.clip()
  rect(
    ctx,
    -w,
    26,
    2 * w,
    h,
    gradient(ctx, 0, 26, 0, 110, ['#44648a', '#7397b7', '#34588b', '#0e244c', '#071536'])
  )
  halo(ctx, -17, 93, 31, 29, '#a4d9ff', 0.45)
  disc(ctx, -17, 93, 4, '#daf5ff')
  // Several layers of snow-covered trees beyond the glass.
  for (let layer = 0; layer < 3; layer++) {
    for (let x = -w; x <= w; x += (1 + random()) * (2 + layer)) {
      const y = 43 - layer * 7
      const top = y + 4 + random() * (14 + 8 * layer) + Math.abs(x) * 0.37
      const trunk = ['#395877', '#173b60', '#0b2545'][layer]
      rect(ctx, x - 0.3, y - 8, 0.6, top - y + 8, trunk)
      for (let base = y; base < top; base += 0.4 + random()) {
        const spread = (top - base) / 5 + 0.15
        for (const side of [-1, 1]) {
          const tip = x + side * (0.55 + 0.8 * random()) * spread
          const drop = spread * (0.2 + 0.25 * random())
          ctx.beginPath()
          ctx.moveTo(x, base + 0.3)
          for (let i = 1; i <= 8; i++) {
            ctx.lineTo(x + ((tip - x) * i) / 8, base - (drop * i) / 8 + random() * 0.47)
          }
          ctx.lineTo(x, base - 1.85)
          ctx.fillStyle = trunk
          ctx.fill()
          ctx.strokeStyle = '#c7e2fc43'
          ctx.lineWidth = 0.18
          ctx.stroke()
        }
      }
    }
  }
  halo(ctx, 1, 28, 62, 28, '#85accd', 0.44)
  for (let i = 0; i < 430; i++) {
    disc(ctx, (random() - 0.5) * 90, 26 + random() * h, 0.04 + random() ** 4 * 0.46, '#daeeff9c')
  }
  for (let i = 0; i < 36; i++) {
    const x = (random() - 0.5) * 90
    halo(ctx, x, 34 + random() * 11, 1.3, 1.4, '#ffe9ab', 0.85)
  }
  for (let i = 0; i < 4; i++) {
    const y = 26 + i * 21
    rect(ctx, -w, y, 90, 4, gradient(ctx, 0, y, 0, y + 4, ['#e2f6ff80', '#8ebfff00']))
    rect(ctx, -w, y, 90, 0.8, '#101622')
    rect(ctx, -w, y - 0.3, 90, 0.3, '#a1c0cc')
  }
  for (let i = 1; i < 8; i++) {
    const x = i * 11.25 - w
    const bar = i % 2 ? 0.7 : 1.6
    rect(ctx, x - bar / 2, 26, bar, h, '#12191e')
    rect(ctx, x - bar / 2, 26, 0.2, h, '#a5c8d2')
  }
  ctx.restore()
  panel(ctx, -47.3, 24, 94.6, 88, ['#291410', '#965621', '#321914', '#170c0a', '#77604c'])
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    // Crooked folds taper at the tiebacks.
    for (let i = 0; i < 9; i++) {
      const x = 56 - i * 3.05,
        waist = 53 - i * 1.56
      for (let j = 0; j < 18; j++) {
        const dx = j * 0.27
        const k = (Math.cos(j * 0.29 - 2) + 1) / 2
        ctx.strokeStyle = 'hsl(349,70%,' + (8 + 25 * k) + '%)'
        ctx.lineWidth = 0.44
        ctx.beginPath()
        ctx.moveTo(x + dx, 114)
        ctx.bezierCurveTo(x + dx - 2, 93, waist + dx - 5, 62, waist + dx * 0.55, 45)
        ctx.quadraticCurveTo(x + dx + 3, 17, x + dx + 6, 6 + 2 * k)
        ctx.stroke()
      }
    }
    rect(ctx, 40, 44, 15, 2.5, gradient(ctx, 40, 0, 55, 0, ['#855215', '#edc171', '#7a4116']))
    rect(ctx, 41, 34, 0.38, 11, '#bd9045')
    disc(ctx, 41, 33.5, 1, '#bf8737')
    ctx.restore()
  }
}

function library(ctx, x, random) {
  const colors = ['#80332a', '#28554b', '#96421b', '#1c3234', '#814324', '#79552e']
  rect(ctx, x - 38, 0, 76, 95, '#21140f')
  for (let row = 0; row < 5; row++) {
    const y = 25 + row * 13.4
    for (let j = -36; j < 35;) {
      const w = 0.9 + random() * 2.6
      const h = 7 + random() * 5.4
      const tone = colors[Math.floor(random() * colors.length)]
      rect(ctx, x + j, y, w, h, gradient(ctx, x + j, 0, x + j + w, 0, ['#140e09', tone, '#281411']))
      rect(ctx, x + j, y + h - 1.5, w, 0.19, '#b47c41')
      rect(ctx, x + j, y + 1.5, w, 0.18, '#82502b')
      if (w > 1.6) {
        rect(ctx, x + j + w * 0.2, y + h * 0.6, w * 0.6, 0.15, '#daa85a')
        rect(ctx, x + j + w * 0.27, y + h * 0.6 - 0.46, w * 0.45, 0.12, '#eecb8f')
        disc(ctx, x + j + w * 0.5, y + h * 0.4, 0.22, '#c49f68')
      }
      j += w + random() * 0.35
    }
    rect(ctx, x - 37, y - 1, 74, 1.15, '#5c3721')
    rect(ctx, x - 37, y, 74, 0.3, '#a37240')
  }
  for (const col of [-36, -12, 12, 36]) {
    rect(ctx, x + col - 1, 0, 2, 94, '#392014')
    rect(ctx, x + col - 1, 0, 0.4, 94, '#8d6339')
  }
  for (const col of [-36, -12, 12]) panel(ctx, x + col + 1, 2, 22, 19, ['#0d0808', '#85512b', '#362015'])
}

function mantel(ctx, random) {
  ctx.save()
  ctx.translate(hearth, 0)
  halo(ctx, 0, 33, 85, 89, '#ef8323', 0.36)
  rect(ctx, -34, 0, 68, 43, gradient(ctx, 0, 0, 0, 43, ['#54301c', '#94603d', '#542c17', '#342014']))
  for (const side of [-1, 1])
    panel(ctx, side * 28 - 5, 3, 10, 30, ['#351b0f', '#b47a4d', '#6c422c', '#351808'])
  rect(ctx, -22, 0, 44, 32, '#0f0907')
  for (let row = 0; row < 10; row++) {
    for (let j = 0; j < 6; j++) {
      const x = -21 + j * 7 + (row % 2) * 2
      rect(ctx, x, 3.1 * row, 6.7, 2.9, row % 2 ? '#31150f' : '#21100e')
    }
  }
  halo(ctx, 0, 11, 24, 25, '#ee5507', 1)
  halo(ctx, 0, 7, 15, 9, '#ffd65e', 1)
  for (let i = 0; i < 65; i++)
    disc(ctx, 37 * (random() - 0.5), 3 + random() * 2.5, 0.8, random() > 0.8 ? '#ff7310' : '#40150d')
  panel(ctx, -23.6, 0, 47.2, 33, ['#28110b', '#f2a244', '#44210e', '#9f6540'])
  for (const x of [-27, -13, 2, 17]) {
    ctx.save()
    ctx.translate(x, 41)
    ctx.rotate((random() - 0.75) * 0.35)
    ctx.beginPath()
    ctx.moveTo(-3.2, 0)
    ctx.lineTo(-3, -12)
    ctx.bezierCurveTo(-3, -17, 2, -17, 9, -13)
    ctx.bezierCurveTo(12, -11, 9, -7, 6, -8)
    ctx.lineTo(3.2, -9)
    ctx.lineTo(3.2, 0)
    ctx.closePath()
    ctx.fillStyle = gradient(ctx, -3, 0, 5, 0, ['#490919', '#bd2032', '#dc362e', '#86221d'])
    ctx.strokeStyle = '#170e0b7c'
    ctx.lineWidth = 1.3
    ctx.stroke()
    ctx.fill()
    rect(ctx, -3.8, -3.5, 7.6, 4, gradient(ctx, -3, 0, 3, 0, ['#cf925b', '#ffe5b9', '#ecbe8c']))
    for (let i = 0; i < 8; i++) {
      disc(ctx, 1.35 * Math.cos((tau * i) / 8), -7 + 1.35 * Math.sin((tau * i) / 8), 0.3, '#facc86')
    }
    ctx.restore()
  }
  // Pine wreath and mantel garland.
  halo(ctx, 0, 77, 31, 31, '#da8b38', 0.31)
  for (let i = 0; i < 850; i++) {
    const a = random() * tau
    const r = 14 + random() * 7
    const garland = i >= 550
    const x = garland ? (random() - 0.5) * 71 : r * Math.cos(a)
    const y = garland ? 44 + random() * 3.5 : 77 + r * Math.sin(a)
    disc(ctx, x, y, 0.7 + random() * 1.3, ['#153322', '#0b261e', '#21422a', '#283d23'][i % 4])
    ctx.strokeStyle = ['#3a622f', '#0b231a', '#396131', '#313819'][i % 4]
    ctx.lineWidth = 0.21
    ctx.beginPath()
    for (let n = 0; n < 5; n++) {
      const b = (garland ? -0.8 : a + 1.2) + 0.25 * n
      ctx.moveTo(x, y)
      ctx.lineTo(x + 3 * Math.cos(b), y + 3 * Math.sin(b))
    }
    ctx.stroke()
    if (i % 5 === 0) {
      disc(ctx, x, y, 0.84, i % 3 ? '#aa1421' : '#d99b21')
      disc(ctx, x - 0.22, y + 0.24, 0.26, '#ffc39a')
    }
  }
  for (let i = 0; i < 35; i++) {
    const a = (i * tau) / 35
    const r = 15 + 5 * random()
    lamp(ctx, Math.cos(a) * r, 77 + Math.sin(a) * r, 0.27 + 0.23 * random())
  }
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(0, 60)
    ctx.bezierCurveTo(10 * side, 69, 12 * side, 56, 6 * side, 57)
    ctx.lineTo(8 * side, 49)
    ctx.lineTo(3 * side, 51)
    ctx.fillStyle = gradient(ctx, 0, 57, side * 9, 62, ['#4c0c0a', '#de3625', '#a81327'])
    ctx.fill()
    for (let i = 0; i < 3; i++) {
      const x = side * (24 + i * 4.5)
      const h = [6, 10, 8][i]
      rect(ctx, x - 1, 46, 2, h, '#e7b377')
      lamp(ctx, x, 47 + h, 0.94)
    }
  }
  disc(ctx, 0, 60, 2.4, '#cb2022')
  lamp(ctx, -0.6, 60.4, 0.4)
  lampString(ctx, -35, 46.5, 70, 3, random)
  ctx.restore()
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

// The intro and finish dollies can be outside two walls at once. Continue
// the visible surfaces beyond each corner to fill the edges on wide screens.
function backdrop(parent, map, horizontal, glossy = false) {
  const w = 3 * 210,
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
  return addMesh(parent, new THREE.PlaneGeometry(w, h), surface)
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
  for (let i = 0; i < 16; i++) {
    const angle = (i * tau) / 16 + 0.17
    const r = i % 2 ? 23 : 18.6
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
  blockBatch(parent, boxes, material)
  blockBatch(parent, bows, material, new THREE.TorusGeometry(1, 0.27, 6, 14))
  return parcels
}

function buildWall(root, angle, map, material, type) {
  const wall = new THREE.Group()
  wall.rotation.y = angle
  wall.position.set(-half * Math.sin(angle), 0, -half * Math.cos(angle))
  root.add(wall)
  backdrop(wall, map, false).position.y = height / 2
  const walnut = 0x4a2a1d,
    gold = 0xb18449
  const blocks = [
    [0, 1.1, 0.65, 630, 2.2, 1.3, walnut],
    [0, 128, 0.9, 630, 2.7, 1.8, walnut],
    [0, 127.4, 1.85, 630, 0.33, 0.18, gold],
    [0, 132, 1.5, 630, 5.4, 3, walnut],
    [0, 130.6, 3, 630, 0.6, 0.3, gold],
  ]
  if (type === 'window') {
    blocks.push(
      [-16, 115, 1, 119, 1.7, 2, walnut],
      [-16, 114.4, 2, 119, 0.44, 0.3, gold],
      [-16, 25, 1.65, 79, 1.1, 3.3, 0x7d5641]
    )
  } else {
    blocks.push([-51, 95, 1.8, 79, 3, 3.6, walnut], [-51, 93.7, 3.6, 79, 0.24, 0.12, gold])
    for (const x of [-87, -63, -39, -15]) blocks.push([x, 47, 1, 1.2, 94, 2, walnut])
    for (let i = 0; i < 5; i++) blocks.push([-51, 24.5 + 13.4 * i, 1, 73, 1, 2, walnut])
    if (type === 'mantel') {
      blocks.push(
        [hearth, 1.1, 5, 77, 2.2, 10, 0x542916],
        [hearth, 43.5, 2, 73, 2.3, 4, 0x6b3214],
        [hearth, 43.9, 4.05, 73, 0.32, 0.24, gold]
      )
      for (const dx of [-33, 33]) blocks.push([hearth + dx, 22.4, 1.2, 2.6, 40.4, 2.4, walnut])
    } else {
      blocks.push([51, 95, 1.8, 79, 3, 3.6, walnut])
      for (const x of [87, 63, 39, 15]) blocks.push([x, 47, 1, 1.2, 94, 2, walnut])
      for (let i = 0; i < 5; i++) blocks.push([51, 24.5 + 13.4 * i, 1, 73, 1, 2, walnut])
    }
  }
  blockBatch(wall, blocks, material)
  return wall
}

function fire(wall) {
  const logs = texture(448, 96, (ctx) => {
    for (let i = 0; i < 6; i++) {
      ctx.save()
      ctx.translate(8 + ((127 * i) % 270), 39 + 13 * Math.sin(i * 17))
      ctx.rotate(Math.sin(2 * i) * 0.22)
      rect(
        ctx,
        0,
        -10,
        168,
        29,
        gradient(ctx, 0, -10, 0, 19, ['#ffb440', '#b04113', '#370f08', '#140808', '#380d08'])
      )
      for (let j = 0; j < 12; j++) {
        const x = Math.sin(i * 29 + j * 13.1) * 65 + 76
        rect(ctx, x, (j % 7) * 4 - 10, 21, 1, '#1207009a')
        disc(ctx, x, -7 + (j % 4), 0.9, '#ffec75')
      }
      ctx.restore()
    }
  })
  const logMaterial = new THREE.MeshBasicMaterial({ map: logs, transparent: true, depthWrite: false })
  const pile = addMesh(wall, new THREE.PlaneGeometry(38, 8), logMaterial)
  pile.position.set(hearth, 4.35, 1.4)
  pile.renderOrder = 1
  const map = texture(96, 160, (ctx) => {
    for (let i = 0; i < 48; i++) {
      const f = i / 48
      halo(
        ctx,
        48 + 9 * Math.sin(f * 7),
        145 - 135 * f,
        33 * (1 - f),
        22,
        f > 0.45 ? '#f45410' : '#ffab31',
        0.31 * (1 - f)
      )
    }
    halo(ctx, 47, 132, 20, 33, '#ffeb94', 0.88)
  })
  const material = new THREE.MeshBasicMaterial({
    map,
    color: new THREE.Color(1.35, 1, 0.8),
    fog: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), material, 12)
  wall.add(flames)
  flames.position.set(hearth, 3, 0.8)
  flames.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, 0), 28)
  const tmp = new THREE.Object3D()
  return (time, quality) => {
    flames.count = quality ? 12 : 8
    for (let i = 0; i < flames.count; i++) {
      const f = i / (flames.count - 1) - 0.5
      const t = time * (5 + 0.23 * i) + i * 5.1
      tmp.scale.set(8 + 2 * Math.sin(2.23 * t), 22 + 5 * Math.sin(t) - 14 * Math.abs(f), 1)
      tmp.position.x = f * 32 + 0.45 * Math.cos(t)
      tmp.rotation.z = f * 0.35 + 0.19 * Math.sin(1.45 * t)
      tmp.updateMatrix()
      flames.setMatrixAt(i, tmp.matrix)
    }
    flames.instanceMatrix.needsUpdate = true
  }
}

export function createRoom(scene) {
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
            ctx.save()
            ctx.translate(-16, 0)
            nightWindow(ctx, random)
            ctx.restore()
            sconce(ctx, 73.5)
          } else {
            library(ctx, -51, random)
            if (type === 'mantel') {
              mantel(ctx, random)
              sconce(ctx, -4)
              sconce(ctx, 94)
            } else {
              library(ctx, 51, random)
              sconce(ctx, 0)
            }
          }
        })
      )
    }
    return buildWall(root, (index * Math.PI) / 2, maps.get(type), trim, type)
  })
  const flicker = fire(walls[0])
  const parcels = presents(root, random)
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
    update(camera, time, quality) {
      // The opening camera crosses the near wall. Cull all its trims together.
      for (const wall of walls) {
        wall.visible = wall.position.dot(camera.position) < half * (half - 4)
      }
      if (walls[0].visible) flicker(time, quality)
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
