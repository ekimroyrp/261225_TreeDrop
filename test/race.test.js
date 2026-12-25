import test from 'node:test'
import assert from 'node:assert/strict'
import { RADIUS, RAMP_HALF_WIDTH, createCourse, at, shortcut, obstacleX, canopyRadius, rampHeight } from '../src/course.js'
import { Race, STEP, GLASS_SPEED, GRAVITY, JUMP_HEIGHT } from '../src/race.js'

const course = createCourse()

function advance(race, until, input, seconds = 10) {
  for (let tick = 0; tick < seconds / STEP; tick++) {
    if (until()) return
    race.step(STEP, input)
  }
  assert.fail(`Timed out in ${race.phase} at distance ${race.d}`)
}

function fallAndRetry(race, skip) {
  const checkpoint = race.checkpoint
  advance(race, () => race.phase === 'fall', { drive: 0, steer: 1 })
  const elapsed = race.elapsed
  if (skip) {
    advance(race, () => race.canSkip)
    race.skip()
  } else {
    advance(race, () => race.phase === 'break')
    const impact = race.tumbleAt(race.tumble.flight)
    assert.ok(Math.abs(impact.y - 0.5) < 1e-6)
    advance(race, () => race.phase === 'return')
  }
  advance(race, () => race.phase === 'drop')
  assert.equal(race.elapsed, elapsed, 'fall and recovery should not count as driving')
  assert.equal(race.checkpoint, checkpoint)
  assert.equal(race.d, course.checkpoints[checkpoint])
  assert.equal(race.x, 0)
  assert.equal(race.branch, null)
  advance(race, () => race.phase === 'race')
}

// A driver reacts once per display frame to the chevrons and obstacles.
// All progress, steering and jumping go through the game's normal input path.
function ride({ drive = 0, fps = 60, rings = false, offset = 0, retry = false }) {
  const jumps = [
    ...course.gaps.map((g) => g.d - 2.9 + offset),
    ...course.obstacles.filter((o) => o.gingerbread).map((o) => o.d - 4.6),
    ...(rings ? course.rings.map((r) => r.d - 5.3 + offset) : []),
  ].sort((a, b) => a - b)
  const events = []
  const race = new Race(course, (event) => events.push(event))
  race.skip()
  const splits = []
  let start = 0
  let nextJump = 0
  let nextRetry = 0
  for (let frame = 0; frame < fps * 210 && race.phase !== 'won'; frame++) {
    if (retry && race.phase === 'race' && race.checkpoint === nextRetry) {
      fallAndRetry(race, nextRetry++ % 2 === 1)
    }
    if (race.d >= jumps[nextJump]) {
      race.jump()
      nextJump++
    }
    const ring = course.rings[splits.length]
    const target = rings && ring && ring.d > race.d && ring.d - race.d < 18 ? ring.x : 0
    const steer = Math.min(1, Math.max(-1, (target - race.x) * 1.5 - race.vx * 0.1))
    for (let i = 0; i < 1 / (fps * STEP); i++) {
      const before = race.d
      race.step(STEP, { drive, steer })
      if (race.phase === 'fall') assert.fail(`Unplanned fall at distance ${race.d}`)
      if (ring && before < ring.d && race.d >= ring.d) start = race.elapsed
      if (ring && before < ring.end && race.d >= ring.end) splits.push(race.elapsed - start)
    }
  }
  assert.equal(race.phase, 'won')
  assert.equal(race.crashes, retry ? course.checkpoints.length : 0)
  assert.equal(race.checkpoint, course.checkpoints.length - 1)
  assert.equal(race.shortcuts, rings ? course.rings.length : 0)
  assert.equal(events.filter((e) => e === 'land').length, jumps.length)
  assert.ok(!events.includes('hit'), 'clean route should avoid every present')
  const elapsed = race.elapsed
  race.step(STEP)
  assert.equal(race.elapsed, elapsed, 'finish time must be final')
  return { elapsed, splits }
}

for (const drive of [0, 1]) {
  test(`clean ${drive ? 'accelerated' : 'coasting'} runs, including early and late jumps at 30 and 60 FPS`, () => {
    const main = ride({ drive })
    assert.ok(main.elapsed >= 120 && main.elapsed <= 180)
    assert.deepEqual(ride({ drive, fps: 30 }), main)
    const fast = ride({ drive, rings: true })
    assert.equal(fast.splits.length, course.rings.length)
    fast.splits.forEach((seconds, i) => assert.ok(seconds < main.splits[i], `shortcut ${i} saves time`))
    assert.ok(fast.elapsed < main.elapsed)
    for (const fps of [30, 60]) {
      for (const offset of [-1.5, 1.5]) {
        const result = ride({ drive, fps, rings: true, offset })
        assert.ok(Math.abs(result.elapsed - fast.elapsed) <= STEP)
      }
    }
  })
}

test('every checkpoint gives enough runway to finish after a real fall', () => {
  assert.ok(ride({ retry: true }).elapsed > ride({}).elapsed)
})

test('intro is untimed and missing a required jump starts a fall', () => {
  const race = new Race(course)
  advance(race, () => race.phase === 'drop')
  assert.equal(race.elapsed, 0)
  advance(race, () => race.phase === 'fall')
  assert.ok(race.d > course.gaps[0].d && race.d < course.gaps[0].end)
  assert.equal(race.crashes, 1)
  race.start(true)
  assert.equal(race.crashes, 0)
  assert.equal(race.elapsed, 0)
  assert.equal(race.d, 0)
})

test('regular takeoffs curl across the full deck and still accept a late jump', () => {
  const race = new Race(course)
  for (const gap of course.gaps) {
    const ramp = course.rampAt(gap.d)
    const middle = (ramp.d + gap.d) / 2
    const lip = rampHeight(ramp, gap.d, 0)
    assert.equal(rampHeight(ramp, ramp.d, 0), 0)
    assert.ok(lip > 0 && rampHeight(ramp, middle, 0) < lip / 2)
    for (const x of [-1.5, 0, 1.5]) {
      assert.equal(rampHeight(ramp, gap.d, x), lip)
      race.start(true)
      race.place(ramp.d - 0.5)
      race.x = x
      advance(race, () => race.d >= middle)
      assert.equal(race.height, rampHeight(ramp, race.d, x))
      advance(race, () => race.d >= gap.d + 0.1)
      assert.equal(race.air, false)
      assert.equal(race.height, lip)
      race.jump()
      advance(race, () => !race.air)
      assert.ok(race.d > gap.end)
      assert.equal(race.crashes, 0)
    }
  }
})

test('steering back over either rail before touchdown saves a jump, including on a narrowing road', () => {
  for (const side of [-1, 1]) {
    for (const [d, offset] of [[0, 1.28], [45, 0]]) {
      const events = []
      const race = new Race(course, (e) => events.push(e))
      race.start(true)
      race.place(d)
      advance(race, () => race.phase === 'race')
      race.speed = 10
      race.x = side * offset
      race.jump()
      let overRail = false
      for (let i = 0; i < 150 && race.air; i++) {
        race.step(STEP, { drive: 1, steer: i < 55 ? side : -side })
        assert.equal(race.phase, 'race')
        if (race.air && Math.abs(race.x) > race.frame.width / 2 + 0.02) overRail = true
      }
      assert.ok(overRail)
      assert.ok(Math.abs(race.x) < race.frame.width / 2)
      assert.equal(events.filter((e) => e === 'land').length, 1)
      assert.equal(race.crashes, 0)
    }
  }
})

test('a rim catch lands once, but a short or wide jump falls without a false landing', () => {
  const gap = course.gaps[3]
  for (const [d, steer, caught] of [[gap.d - 5.8, 0, true], [gap.d - 6.8, 0, false], [0, 1, false]]) {
    const events = []
    const race = new Race(course, (e) => events.push(e))
    race.start(true)
    race.place(d)
    advance(race, () => race.phase === 'race')
    race.speed = 9.45
    race.jump()
    advance(race, () => !race.air || race.phase === 'fall', { drive: 0, steer })
    if (caught) {
      assert.ok(race.d < gap.end && gap.end - race.d <= RADIUS)
      advance(race, () => race.d > gap.end + 1)
      assert.equal(race.phase, 'race')
      assert.equal(race.crashes, 0)
      assert.equal(events.filter((e) => e === 'land').length, 1)
    } else {
      assert.equal(race.phase, 'fall')
      assert.ok(race.height <= 0 && race.tumble.velocity.y < 0)
      assert.ok(!events.includes('land'))
    }
  }
})

test('holding brake over every gap allows the jump to finish before braking resumes', () => {
  const input = { drive: -1, steer: 0 }
  for (const gap of course.gaps) {
    const race = new Race(course)
    race.start(true)
    race.place(gap.d - 7)
    advance(race, () => race.phase === 'race')
    race.speed = 12.2
    advance(race, () => race.d >= gap.d - 5.15, input)
    race.jump()
    advance(race, () => !race.air || race.phase === 'fall', input)
    assert.equal(race.phase, 'race')
    assert.ok(race.d >= gap.end)
    const landingSpeed = race.speed
    race.step(STEP, input)
    assert.ok(race.speed < landingSpeed)
  }
})

test('landing on the last step of a takeoff still allows a jump across the gap', () => {
  const race = new Race(course)
  race.start(true)
  race.place(794.25)
  advance(race, () => race.phase === 'race')
  race.speed = 10
  const input = { drive: 1, steer: 0 }
  race.jump()
  advance(race, () => !race.air || race.phase === 'fall', input)
  assert.equal(race.phase, 'race')
  const gap = course.gaps[4]
  assert.ok(race.d >= gap.d && race.d - gap.d < race.speed * STEP)
  race.jump()
  advance(race, () => !race.air, input)
  assert.ok(race.d > gap.end)
  assert.equal(race.crashes, 0)
})

test('every missed jump and both rail exits preserve the actual direction and speed of travel', () => {
  const race = new Race(course)
  const misses = course.gaps.map((gap) => [gap.d - 5, 0])
  for (const [distance, steer] of [...misses, [1244, 1], [1460, -1]]) {
    race.start(true)
    race.place(distance)
    let previous
    for (let i = 0; i < 4 / STEP && race.phase !== 'fall'; i++) {
      previous = race.position
      race.step(STEP, { drive: 1, steer })
    }
    assert.equal(race.phase, 'fall')
    if (steer) assert.equal(Math.sign(race.x), steer)
    const { flight, velocity } = race.tumble
    const start = race.position
    const motion = start.clone().sub(previous).divideScalar(STEP)
    assert.ok(velocity.distanceTo(motion) < 1e-7)
    for (const t of [0, STEP, flight * 0.25, flight * 0.5, flight]) {
      const expected = start.clone().addScaledVector(motion, t)
      expected.y -= 0.5 * GRAVITY * t * t
      assert.ok(race.tumbleAt(t).distanceTo(expected) < 1e-6)
    }
    assert.ok(Math.abs(race.tumbleAt(flight).y - 0.5) < 1e-6)
  }
})

test('late jump inputs cannot skip the fall or the shatter animation', () => {
  const race = new Race(course)
  race.start(true)
  advance(race, () => race.phase === 'fall')
  for (const t of [0, 0.25, 0.6]) {
    advance(race, () => race.age >= t)
    assert.equal(race.canSkip, false)
    race.skip()
    assert.equal(race.phase, 'fall')
  }
  advance(race, () => race.phase === 'break')
  advance(race, () => race.age >= 1.2)
  assert.equal(race.phase, 'break')
  advance(race, () => race.phase === 'return')
  assert.equal(race.crashes, 1)
})

test('a press launches immediately and an airborne press cannot queue another jump', () => {
  let jumps = 0
  const race = new Race(course, (event) => {
    if (event === 'jump') jumps++
  })
  race.skip()
  advance(race, () => race.phase === 'race')
  race.jump()
  assert.equal(jumps, 1)
  assert.equal(race.air, true)
  assert.ok(race.vy > 0)
  race.step(STEP)
  assert.ok(race.height > 0)
  advance(race, () => race.vy < 0 && race.height < 0.2)
  race.jump()
  advance(race, () => !race.air)
  race.step(STEP)
  assert.equal(jumps, 1)
  assert.equal(race.air, false)
  race.jump()
  assert.equal(jumps, 2)
})

test('braking, coasting and accelerating produce distinct speeds by the first bridge', () => {
  function speed(drive) {
    const race = new Race(course)
    race.skip()
    advance(race, () => race.d >= course.glass[0].d, { drive, steer: 0 })
    return race.speed
  }
  const coast = speed(0)
  assert.ok(speed(-1) < GLASS_SPEED && GLASS_SPEED < coast && coast < speed(1))
})

test('a present hit costs speed without ending the run', () => {
  const obstacle = course.obstacles.find((o) => !o.gingerbread)
  let hits = 0
  const race = new Race(course, (event) => {
    if (event === 'hit') hits++
  })
  race.place(obstacle.d - 8)
  race.skip()
  advance(race, () => race.d >= obstacle.d - 1.5)
  race.x = obstacle.x
  const speed = race.speed
  advance(race, () => race.d >= obstacle.d + 0.5)
  assert.equal(hits, 1)
  assert.ok(race.speed < speed)
  assert.equal(race.phase, 'race')
})

test('cookie collisions follow the moving biscuit across the lane and clear on retry', () => {
  const cookies = course.obstacles.filter((o) => o.gingerbread)
  assert.ok(cookies.length > 1)
  for (const o of cookies) {
    const race = new Race(course)
    race.start(true)
    advance(race, () => race.phase === 'race')
    // Approach at a time when the center lane is free.
    while (Math.abs(obstacleX(o, race.elapsed + STEP)) < 2) race.elapsed += STEP
    race.d = o.d - 0.44
    race.step(STEP)
    assert.equal(race.hit, 0)
    race.d = o.d - 0.44
    race.x = obstacleX(o, race.elapsed + STEP)
    assert.ok(Math.abs(race.x) + 0.8 < course.sample(o.d).width / 2)
    race.step(STEP)
    assert.equal(race.hitObstacle, o)
    assert.ok(race.hit > 0)
    race.respawn()
    assert.equal(race.hitObstacle, null)
  }
})

test('every pane cracks once under normal rolling contact without needing a render frame', () => {
  for (const drive of [0, 1]) {
    let count = 0
    const race = new Race(course, (event) => {
      if (event === 'crack') count++
    })
    race.start(true)
    advance(race, () => race.phase === 'race')
    for (const span of course.glass) {
      for (const other of [...course.gaps, ...course.rings, ...course.loopRanges]) {
        assert.ok(span.end < (other.d ?? other.start) || span.d > other.end)
      }
      assert.ok(!course.checkpoints.some((d) => d >= span.d && d <= span.end))
      race.d = span.d - 0.1
      advance(race, () => race.d >= span.end, { drive, steer: 0 })
      assert.equal(race.crashes, 0)
    }
    assert.equal(count, race.panes.length)
    for (const pane of race.panes) assert.equal(race.glass[pane.index].d, pane.d)
  }
})

test('sustained braking breaks through each glass bridge and a retry restores support', () => {
  for (const span of course.glass) {
    const race = new Race(course)
    race.start(true)
    race.place(span.d - 0.1)
    race.checkpoint = course.checkpoints.findLastIndex((d) => d < span.d)
    advance(race, () => race.phase === 'race')
    race.speed = 14.5
    advance(race, () => race.phase !== 'race' || race.d >= span.end, { drive: -1, steer: 0 })
    assert.equal(race.phase, 'fall')
    assert.equal(race.crashes, 1)
    const pane = race.panes.find((p) => race.d >= p.d && race.d < p.end)
    const { collapse } = race.glass[pane.index]
    assert.ok(race.elapsed >= collapse && race.elapsed < collapse + STEP)
    assert.ok(race.d < pane.end - RADIUS)
    const p = race.tumbleAt(0.2)
    const drift = p.clone().sub(race.position).setY(0)
    assert.ok(p.y < race.frame.p.y)
    assert.ok(drift.dot(race.frame.forward) > 0 && drift.length() < RADIUS)
    assert.ok(Math.abs(race.tumbleAt(race.tumble.flight).y - 0.5) < 1e-6)
    advance(race, () => race.canSkip)
    race.skip()
    assert.equal(race.d, course.checkpoints[race.checkpoint])
    assert.equal(race.glass.length, 0)
  }
})

test('accelerating early or jumping just before collapse saves a slow glass crossing', () => {
  for (const jump of [false, true]) {
    const race = new Race(course)
    race.skip()
    const brake = { drive: -1, steer: 0 }
    advance(race, () => race.glass[0], brake)
    assert.ok(race.speed < GLASS_SPEED)
    if (jump) {
      advance(race, () => race.elapsed >= race.glass[0].collapse - STEP, brake)
      race.jump()
    }
    advance(race, () => race.d >= course.glass[0].end, { drive: 1, steer: 0 })
    assert.equal(race.crashes, 0)
    assert.equal(!!race.glass[1], !jump)
    const lastPane = race.panes.findLast((pane) => pane.end <= course.glass[0].end)
    assert.ok(race.glass[lastPane.index], 'the landing should crack the remaining glass')
    race.start(true)
    assert.equal(race.glass.length, 0)
  }
})

test('the first two tunnels come before the first loop and deep passes cross the tree', () => {
  const race = new Race(course)
  race.skip()
  advance(race, () => race.phase === 'race')
  advance(race, () => race.d >= course.tunnels[0].d, undefined, 3)
  assert.ok(course.tunnels[1].end < course.loopRanges[0].start)
  assert.ok(course.tunnels.length >= 12)
  let crossings = 0
  for (const { d, end } of course.tunnels) {
    const entrance = course.sample(d).p.setY(0)
    const exit = course.sample(end).p.setY(0)
    let deepest = 0, closest = Infinity
    for (let s = d; s <= end; s += 0.25) {
      const { p, width } = course.sample(s)
      const r = Math.hypot(p.x, p.z)
      deepest = Math.max(deepest, canopyRadius(p.y) - r)
      closest = Math.min(closest, r)
      assert.ok(r > 2.1 + width / 2)
    }
    assert.ok(deepest > 2)
    if (closest < 10 && entrance.angleTo(exit) > 2 * Math.PI / 3) crossings++
  }
  assert.ok(crossings >= 4, 'expect multiple close passes emerging on the far side')
})

test('both edges keep moving forward through banked turns', () => {
  let prev = course.sample(0)
  for (let d = 0.25; d < course.length; d += 0.25) {
    const frame = course.sample(d)
    for (const side of [-0.5, 0.5]) {
      const progress = at(frame, frame.width * side).sub(at(prev, prev.width * side)).dot(prev.forward)
      assert.ok(progress > 0.05, `folded inside rail at ${d}`)
    }
    prev = frame
  }
})

test('each right-hand ramp launches through its ring and lands on the shortcut without pressing jump', () => {
  assert.equal(course.ramps.length, course.rings.length)
  for (const [i, ramp] of course.ramps.entries()) {
    const ring = course.rings[i]
    assert.ok(ramp.x - RAMP_HALF_WIDTH > RADIUS)
    for (const drive of [-1, 0, 1]) {
      const race = new Race(course)
      race.skip()
      race.place(ramp.d - 1)
      race.x = ramp.x
      const input = { drive, steer: 0 }
      advance(race, () => race.d >= (ramp.d + ramp.end) / 2, input)
      assert.equal(race.air, false)
      assert.equal(race.height, rampHeight(ramp, race.d, race.x))
      advance(race, () => race.air, input)
      assert.ok(Math.abs(race.d - ramp.end) < 0.12)
      assert.ok(race.height > 0.5 && race.vy > 0)
      advance(race, () => race.d >= ring.d, input)
      assert.equal(race.branch, ring)
      assert.ok(race.height <= JUMP_HEIGHT && Math.abs(race.height + RADIUS - 2.25) < 0.2)
      advance(race, () => !race.air, input)
      assert.ok(race.d >= ring.deckStart && race.d < ring.deckEnd)
      assert.equal(race.height, 0)
      assert.equal(race.crashes, 0)
    }
  }
})

test('early jumps through rings and jumps off shortcuts touch down only on solid track', () => {
  const input = { drive: 1, steer: 0 }
  for (const ring of course.rings) {
    const race = new Race(course)
    race.start(true)
    race.place(ring.d - 10)
    advance(race, () => race.phase === 'race')
    race.x = ring.x
    race.speed = 12.2
    advance(race, () => race.d >= ring.d - 9.8, input)
    race.jump()
    advance(race, () => !race.air, input)
    assert.equal(race.branch, ring)
    assert.ok(race.d >= ring.deckStart && race.d < ring.deckEnd)
    advance(race, () => race.d >= ring.deckEnd - 14, input)
    race.jump()
    advance(race, () => !race.air, input)
    assert.ok(race.d >= ring.end)
    assert.equal(race.branch, null)
    assert.equal(race.crashes, 0)
  }
})

test('missing a ring above solid track leaves the main route playable', () => {
  const race = new Race(course)
  const ring = course.rings[0]
  race.place(ring.d - 15)
  race.skip()
  advance(race, () => race.d >= ring.d - 9)
  advance(race, () => race.x < -0.6, { drive: 0, steer: -1 })
  advance(race, () => race.d >= ring.d - 5)
  race.jump()
  advance(race, () => race.d > ring.end)
  assert.equal(race.phase, 'race')
  assert.equal(race.shortcuts, 0)
  assert.equal(race.crashes, 0)
})

test('loop frames stay continuous and preserve screen-left while inverted', () => {
  assert.ok(course.loopRanges.length > 0)
  for (const { start, end } of course.loopRanges) {
    const apex = course.sample((start + end) / 2)
    assert.ok(apex.up.y < -0.99)
    assert.ok(course.sample(start).up.y > 0.99 && course.sample(end).up.y > 0.99)
    let prev = course.sample(start - 1)
    for (let d = start - 1; d < end + 1; d += 0.1) {
      const f = course.sample(d)
      assert.ok(f.up.dot(prev.up) > 0.99 && f.forward.dot(prev.forward) > 0.99)
      const screenRight = f.forward.clone().cross(f.up)
      assert.ok(at(f, -1).sub(f.p).dot(screenRight) < -0.999)
      prev = f
    }
  }
})

test('ring entry and rejoin positions match the rider on the main route', () => {
  assert.ok(course.rings.length > 0)
  for (const ring of course.rings) {
    const entry = shortcut(course, ring, ring.d)
    const exit = shortcut(course, ring, ring.end)
    assert.ok(entry.p.distanceTo(at(course.sample(ring.d), ring.x)) < 1e-6)
    assert.ok(exit.p.distanceTo(course.sample(ring.end).p) < 1e-6)
  }
})

test('hills outside loops have sustained climbs and drops with smooth changes of pitch', () => {
  let previous = course.sample(0)
  let climbing = false,
    hills = 0
  let maxGrade = 0,
    minGrade = 0
  for (let d = 0.25; d < course.length; d += 0.25) {
    const frame = course.sample(d)
    const grade = frame.forward.y
    if (frame.loop) {
      climbing = false
    } else {
      assert.ok(Math.abs(grade - previous.forward.y) < 0.08, `sudden pitch at ${d}`)
      maxGrade = Math.max(maxGrade, grade)
      minGrade = Math.min(minGrade, grade)
      if (grade > 0.18) climbing = true
      if (climbing && grade < -0.22) {
        climbing = false
        hills++
      }
    }
    previous = frame
  }
  assert.ok(hills >= 8, 'expect repeated climbs followed by descents')
  assert.ok(maxGrade > 0.3 && minGrade < -0.35)
})

test('each narrow section has a clear lane and supports small steering corrections at speed', () => {
  const narrows = []
  let current
  for (let d = 0; d < course.length; d += 0.2) {
    const { width } = course.sample(d)
    // Each curb extends 0.23 units into the road at deck height.
    assert.ok(width >= 2 * (RADIUS + 0.23), `no room for the ornament at ${d}`)
    if (width < 1.6) {
      if (!current) {
        current = { start: d }
        narrows.push(current)
      }
      current.end = d
    } else current = null
  }
  assert.ok(narrows.length >= 8, 'expect multiple single-lane stretches')
  assert.ok(course.obstacles.every((o) => course.sample(o.d).width > 6))
  for (const { start, end } of narrows) {
    for (const steer of [-0.2, 0.2]) {
      const race = new Race(course)
      race.place(start - 7)
      race.skip()
      advance(race, () => race.phase === 'race')
      advance(
        race,
        () => {
          assert.equal(race.phase, 'race', `fell entering the narrow lane at ${start}`)
          if (race.d >= start) {
            assert.ok(Math.abs(race.x) + RADIUS <= race.frame.width / 2, `overhang at ${race.d}`)
          }
          return race.d >= end
        },
        { drive: 1, steer }
      )
      advance(race, () => race.d > end + 4)
      assert.equal(race.crashes, 0)
    }
  }
})
