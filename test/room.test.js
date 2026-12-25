import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Scene, Vector3 } from 'three/webgpu'
import { OBB } from 'three/addons/math/OBB.js'
import { createCourse, shortcut } from '../src/course.js'
import { createRoom } from '../src/room.js'

test('floor presents and bows stay clear of the course and chase camera', (t) => {
  // Generate the actual seeded layout without painting the room textures.
  const noop = () => {}
  const gradient = () => ({ addColorStop: noop })
  const ctx = new Proxy({ createLinearGradient: gradient, createRadialGradient: gradient }, {
    get: (target, key) => target[key] ?? noop,
  })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  globalThis.innerWidth = 1280
  globalThis.innerHeight = 720
  t.after(() => {
    delete globalThis.document
    delete globalThis.innerWidth
    delete globalThis.innerHeight
  })
  const scene = new Scene()
  const room = createRoom(scene, null)
  t.after(() => room.dispose())
  scene.updateMatrixWorld()
  const boxes = []
  const transform = new Matrix4()
  const gifts = scene.getObjectByName('Floor presents')
  gifts.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, transform)
      transform.premultiply(mesh.matrixWorld)
      boxes.push(new OBB().fromBox3(mesh.geometry.boundingBox).applyMatrix4(transform))
    }
  })
  assert.ok(boxes.length > 0)

  // Force a landing in the first gift and check both batches, including
  // the bows. A checkpoint retry must restore the complete layout.
  const original = gifts.children.map((mesh) => mesh.instanceMatrix.array.slice())
  room.frameImpact(boxes[0].center)
  for (const mesh of gifts.children) {
    mesh.getMatrixAt(0, transform)
    assert.ok(new Vector3().setFromMatrixPosition(transform).y < 0)
  }
  room.frameImpact(null)
  gifts.children.forEach((mesh, i) => assert.deepEqual(mesh.instanceMatrix.array, original[i]))

  // Include the underside, both rails, the jumping rider and the camera
  // trailing 3.76 units behind the ball, even on steep banked sections.
  const course = createCourse()
  for (const ring of [null, ...course.rings]) {
    for (let d = ring?.d ?? 0; d < (ring?.end ?? course.length); d += 0.2) {
      const f = ring ? shortcut(course, ring, d) : course.sample(d)
      const w = f.width / 2 + 0.5
      const local = new Box3(new Vector3(-w, -0.75, -0.5), new Vector3(w, 4.5, 4.2))
      transform.makeBasis(f.right, f.up, f.forward.clone().negate()).setPosition(f.p)
      const corridor = new OBB().fromBox3(local).applyMatrix4(transform)
      if (boxes.some((box) => box.intersectsOBB(corridor))) assert.fail(`Floor present at distance ${d}`)
    }
  }
})
