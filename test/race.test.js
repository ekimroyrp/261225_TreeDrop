import test from 'node:test'
import assert from 'node:assert/strict'
import { RADIUS, createCourse, at, shortcut } from '../src/course.js'
import { Race, STEP } from '../src/race.js'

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
    ...course.obstacles.filter((o) => o.x === 0).map((o) => o.d - 4.6),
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

test('braking, coasting and accelerating produce distinct speeds by the first gap', () => {
  function speed(drive) {
    const race = new Race(course)
    race.skip()
    advance(race, () => race.d >= course.gaps[0].d - 4, { drive, steer: 0 })
    return race.speed
  }
  const coast = speed(0)
  assert.ok(speed(-1) < coast && coast < speed(1))
})

test('a present hit costs speed without ending the run', () => {
  const obstacle = course.obstacles.find((o) => o.x === 0)
  let hits = 0
  const race = new Race(course, (event) => {
    if (event === 'hit') hits++
  })
  race.place(obstacle.d - 8)
  race.skip()
  advance(race, () => race.d >= obstacle.d - 1.5)
  const speed = race.speed
  advance(race, () => race.d >= obstacle.d + 0.5)
  assert.equal(hits, 1)
  assert.ok(race.speed < speed)
  assert.equal(race.phase, 'race')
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
