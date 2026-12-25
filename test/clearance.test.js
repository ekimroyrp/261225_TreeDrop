import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Scene, Triangle, Vector3 } from 'three/webgpu'
import { createCourse, RADIUS, shortcut } from '../src/course.js'
import { JUMP_HEIGHT } from '../src/race.js'
import { createTree } from '../src/tree.js'

// Index short sections of the road so each tree triangle only needs testing
// against nearby bends. Use the same local coordinate system on inverted loops.
function indexCourse(course) {
  const cells = new Map()
  const cell = (n) => Math.floor(n / 4)
  function visit(box, callback) {
    const { min, max } = box
    for (let x = cell(min.x); x <= cell(max.x); x++)
      for (let y = cell(min.y); y <= cell(max.y); y++)
        for (let z = cell(min.z); z <= cell(max.z); z++) callback(x + 128 * (y + 128 * z))
  }
  for (const ring of [null, ...course.rings]) {
    for (let d = ring?.d ?? 0; d < (ring?.end ?? course.length); d += 0.25) {
      const f = ring ? shortcut(course, ring, d) : course.sample(d)
      const w = f.width / 2
      const jump = f.loop ? 0 : JUMP_HEIGHT
      const eye = (w - 0.13) * 0.74 + 0.12
      const road = new Box3(new Vector3(-w, -0.26, -0.14), new Vector3(w, RADIUS * 2 + jump, 0.14))
      const camera = new Box3(new Vector3(-eye, 2.11, -3.91), new Vector3(eye, 2.39 + jump * 0.54, -3.61))
      const transform = new Matrix4().makeBasis(f.right, f.up, f.forward).setPosition(f.p)
      const bounds = road.clone().union(camera).applyMatrix4(transform)
      const section = { road, camera, bounds, local: transform.invert(), d, ring, last: -1 }
      visit(bounds, (key) => {
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(section)
      })
    }
  }
  const bounds = new Box3(), local = new Triangle()
  let number = 0
  return (triangle) => {
    number++
    bounds.setFromPoints([triangle.a, triangle.b, triangle.c])
    visit(bounds, (key) => {
      const items = cells.get(key)
      if (!items) return
      for (const section of items) {
        if (section.last === number || !section.bounds.intersectsBox(bounds)) continue
        section.last = number
        local.copy(triangle)
        for (const v of [local.a, local.b, local.c]) v.applyMatrix4(section.local)
        for (const region of ['road', 'camera']) {
          if (section[region].intersectsTriangle(local))
            assert.fail(`Tree intersects ${region} on ${section.ring ? 'shortcut' : 'main route'} at ${section.d}`)
        }
      }
    })
  }
}

test('tree geometry stays clear of the track, jumps and chase camera', (t) => {
  // Only geometry is needed here. Keep all needle triangles, even clear texels.
  const noop = () => {}
  const ctx = new Proxy({ createRadialGradient: () => ({ addColorStop: noop }) }, {
    get: (target, key) => target[key] ?? noop,
  })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => { delete globalThis.document })
  const scene = new Scene(), course = createCourse()
  const tree = createTree(scene, course)
  t.after(() => tree.dispose())
  const check = indexCourse(course)
  const world = new Matrix4(), triangle = new Triangle()
  scene.updateMatrixWorld()
  scene.traverse((obj) => {
    if (!obj.isMesh || obj.material.transparent) return
    const { index, attributes: { position } } = obj.geometry
    const count = index?.count ?? position.count
    for (let n = 0; n < (obj.isInstancedMesh ? obj.count : 1); n++) {
      if (obj.isInstancedMesh) {
        obj.getMatrixAt(n, world)
        world.premultiply(obj.matrixWorld)
      } else world.copy(obj.matrixWorld)
      for (let i = 0; i < count; i += 3) {
        triangle.a.fromBufferAttribute(position, index?.getX(i) ?? i).applyMatrix4(world)
        triangle.b.fromBufferAttribute(position, index?.getX(i + 1) ?? i + 1).applyMatrix4(world)
        triangle.c.fromBufferAttribute(position, index?.getX(i + 2) ?? i + 2).applyMatrix4(world)
        check(triangle)
      }
    }
  })
})
