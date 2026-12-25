import { RADIUS, at, clamp, lerp, obstacleX, rampHeight, shortcut } from './course.js'

export const STEP = 1 / 120
export const INTRO = 5.9
export const DROP = 0.61
export const GRAVITY = 14.6
export const DROP_HEIGHT = 0.5 * GRAVITY * DROP * DROP
const JUMP_SPEED = 7.5
const SHORTCUT_SPEED = 16.8
export const JUMP_HEIGHT = (JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY)
export const GLASS_SPEED = 6.7
const idle = { steer: 0, drive: 0 }

// The crossbars and the simulation use exactly the same pane boundaries.
export function glassLayout(spans) {
  let index = 0
  return spans.map(({ d, end }) => {
    const count = Math.ceil((end - d) / 2.4)
    return Array.from({ length: count }, (_, i) => ({
      d: lerp(d, end, i / count),
      end: lerp(d, end, (i + 1) / count),
      index: index++,
    }))
  })
}

export class Race {
  constructor(course, emit = () => {}) {
    this.course = course
    this.emit = emit
    this.panes = glassLayout(course.glass).flat()
    this.start()
  }

  start(skip = false) {
    this.elapsed = 0
    this.crashes = 0
    this.shortcuts = 0
    this.checkpoint = 0
    this.place(0)
    this.enter(skip ? 'drop' : 'intro')
  }

  place(d) {
    Object.assign(this, {
      d,
      x: 0,
      vx: 0,
      height: DROP_HEIGHT,
      vy: 0,
      speed: 0,
      roll: 0,
      lean: 0,
      branch: null,
      launch: false,
      hit: 0,
      hitObstacle: null,
      air: false,
      glass: [],
    })
  }

  enter(phase) {
    this.phase = phase
    this.age = 0
    this.emit(phase, this)
  }

  get frame() {
    return this.branch ? shortcut(this.course, this.branch, this.d) : this.course.sample(this.d)
  }
  get position() {
    return this.positionOn(this.frame)
  }
  positionOn(frame) {
    const ring = this.branch
    const lift = ring && this.d > ring.deckEnd
      ? 0.54 * Math.sin(Math.PI * (ring.end - this.d) / (ring.end - ring.deckEnd))
      : 0
    return at(frame, this.x, this.height + RADIUS + lift)
  }
  get gap() {
    return this.course.gaps.find((g) => this.d >= g.d && this.d < g.end)
  }
  get ramp() {
    return this.course.rampAt(this.d)
  }
  jump() {
    if (this.phase !== 'race' || this.air || this.frame.loop) return
    // A manual jump from the curved deck and a launch off its lip both
    // peak at the usual jump height, inside the ring and clear of branches.
    this.vy = Math.sqrt(2 * GRAVITY * (JUMP_HEIGHT - this.height))
    this.air = true
    this.emit('jump', this)
  }
  carryAcross(distance) {
    // Extend an early jump just enough to clear the open stretch at
    // either end of a shortcut. Leave higher arcs alone.
    const t = distance / SHORTCUT_SPEED
    this.vy = Math.max(this.vy, 0.5 * GRAVITY * t - this.height / t)
  }
  get canSkip() {
    // A late jump or a second touch must not instantly dismiss the fall.
    if (this.phase === 'intro') return true
    if (this.phase !== 'fall' && this.phase !== 'break') return false
    const elapsed = this.phase === 'break' ? this.tumble.flight + this.age : this.age
    return elapsed >= 0.65
  }
  skip() {
    if (this.phase === 'intro' || this.phase === 'return') this.enter('drop')
    else if (this.canSkip) this.respawn()
  }
  respawn() {
    this.place(this.course.checkpoints[this.checkpoint])
    this.enter('return')
  }
  fall(previous, dt, throughGlass = false) {
    const p = this.position
    // Measure world motion across the final step, including steering,
    // banking and any jump. Only gravity bends the free-flight path.
    const velocity = p.clone().sub(previous).multiplyScalar(1 / dt)
    if (throughGlass) {
      // The collapsing pane absorbs some speed as it drops away.
      velocity.multiplyScalar(0.34)
      velocity.y = Math.min(-2.8, velocity.y)
    }
    const impactSpeed = Math.sqrt(velocity.y ** 2 + 2 * GRAVITY * (p.y - 0.5))
    const flight = (velocity.y + impactSpeed) / GRAVITY
    this.tumble = { p, velocity, flight }
    this.crashes++
    this.enter('fall')
  }
  tumbleAt(t) {
    const { p: start, velocity } = this.tumble
    const p = start.clone().addScaledVector(velocity, t)
    p.y -= 0.5 * GRAVITY * t * t
    return p
  }

  glassGaveWay(from) {
    const pane = this.panes.find((p) => this.d >= p.d && this.d < p.end)
    if (!pane) return false
    // Once within one radius of the next crossbar the rider can roll
    // onto it. Until then, outrun the cracks or jump to clear the hole.
    const support = pane.end - RADIUS
    let hit = this.glass[pane.index]
    if (!hit) {
      const d = Math.max(from, pane.d)
      const time = this.elapsed - (this.d - d) / this.speed
      const collapse = time + (support - pane.d) / GLASS_SPEED
      hit = this.glass[pane.index] = { d, x: this.x, time, collapse }
      this.emit('crack', this)
    }
    return this.d < support && this.elapsed >= hit.collapse
  }

  step(dt, input = idle) {
    this.age += dt
    if (this.phase === 'intro' || this.phase === 'return') {
      if (this.age >= (this.phase === 'intro' ? INTRO : 0.84)) this.enter('drop')
      return
    }
    if (this.phase === 'fall') {
      if (this.age >= this.tumble.flight) this.enter('break')
      return
    }
    if (this.phase === 'break') {
      if (this.age >= 1.22) this.respawn()
      return
    }
    if (this.phase === 'finish') {
      this.elapsed += dt
      if (this.age >= 0.72) this.enter('won')
      return
    }
    if (this.phase === 'drop') {
      this.elapsed += dt
      this.height = Math.max(0, DROP_HEIGHT - 0.5 * GRAVITY * this.age * this.age)
      if (this.age >= DROP) {
        this.speed = 6.5
        this.enter('race')
      }
      return
    }
    if (this.phase !== 'race') return
    this.elapsed += dt
    const { course } = this
    const f = this.frame
    const previous = this.positionOn(f)
    const oldD = this.d
    const ramp = this.ramp
    const wasAirborne = this.air
    const slope = clamp(-f.forward.y, -0.42, 0.46)
    // Brakes need contact with the deck. Holding brake during a jump
    // coasts until touchdown instead of cutting the jump short in midair.
    const drive = this.air ? Math.max(0, input.drive) : input.drive
    const targetSpeed = 9.45 + slope * 5 + (drive > 0 ? 2.75 : 4.8) * drive
    this.speed += (targetSpeed - this.speed) * dt * (drive < 0 ? 2.8 : 1.5)
    if (f.loop) this.speed = Math.max(this.speed, 8.9)
    if (this.launch) this.speed = Math.max(this.speed, 11)
    if (this.branch) this.speed = Math.max(SHORTCUT_SPEED, this.speed)
    this.d += this.speed * dt
    this.roll += (this.speed * dt) / RADIUS
    const guide = this.branch ? 0.48 : clamp((4.1 - f.width) / 2.7, 0, 1)
    const steer = input.steer * (1 - 0.76 * guide)
    this.vx += (steer * 5.25 - this.vx - this.x * guide * 4.5) * dt * (this.air ? 5 : 11)
    this.x += this.vx * dt
    this.lean += (this.vx * dt) / RADIUS
    this.hit = Math.max(0, this.hit - dt)
    if (this.branch && this.d >= this.branch.end) this.branch = null
    const gap = this.gap
    const floor = ramp ? rampHeight(ramp, this.d, this.x) : 0
    if (this.air) {
      if (this.branch && oldD <= this.branch.deckEnd && this.d > this.branch.deckEnd)
        this.carryAcross(this.branch.end - oldD)
      this.height += this.vy * dt - 0.5 * GRAVITY * dt * dt
      this.vy -= GRAVITY * dt
    } else if (!gap || ramp) {
      // Keep the lip height during the short grace period for a late press.
      this.height = floor
    }
    // Rails are not walls in the air. Resolve support at touchdown, using
    // the width here rather than that of the previous section of road.
    if (!this.air || this.height <= floor) {
      const deck = this.frame
      const half = deck.width / 2
      const abs = Math.abs(this.x)
      const missedSide = abs > half + (this.air ? RADIUS * 0.5 : 0.02)
      // A jump can touch the raised lip in the same step that crosses it.
      // Keep the usual late-press window for riders rolling off that lip.
      const pastLip = gap && (this.air ? oldD > gap.d : this.d > gap.d + 0.48)
      const missedGap = pastLip && gap.end - this.d > RADIUS
      if (missedSide || missedGap) {
        this.fall(previous, dt)
        return
      }
      if (this.air) {
        this.air = false
        this.launch = false
        this.height = floor
        this.vy = 0
        this.emit('land', this)
      }
      // Catch a grazing landing on the curb without reversing a correction
      // back toward the center. Sustained steering can still roll off.
      const curb = half - 0.13
      if (abs > curb - 0.44) {
        if (Math.abs(input.steer) < 0.45 || deck.loop || (wasAirborne && abs > curb)) {
          this.x = clamp(this.x, -curb + 0.44, curb - 0.44)
          if (this.vx * this.x > 0) this.vx *= -0.2
        } else this.vx *= 0.86
      }
    }
    // Apply the launch assist at the same station even if the player
    // jumped early. The center lane clears the ramp and gets no boost.
    if (floor > 0 && !ramp.fullWidth && this.d >= ramp.end) {
      this.launch = true
      if (!this.air) this.jump()
    }
    if (this.d >= course.length) {
      this.d = course.length
      this.enter('finish')
      return
    }
    if (!this.air && !this.branch && this.glassGaveWay(wasAirborne ? this.d : oldD)) {
      this.fall(previous, dt, true)
      return
    }
    for (const o of course.obstacles) {
      const contact = o.d - (o.gingerbread ? 0.43 : 0.63)
      if (oldD >= contact || this.d < contact) continue
      const side = this.x - obstacleX(o, this.elapsed)
      if (Math.abs(side) < 0.97 && this.height < (o.gingerbread ? 1.45 : 1.04)) {
        this.speed *= 0.42
        this.vx = side > 0 ? 3.8 : -3.8
        this.hit = 0.45
        this.hitObstacle = o
        this.emit('hit', this)
      }
    }
    for (const ring of course.rings) {
      if (
        oldD < ring.d &&
        this.d >= ring.d &&
        Math.hypot(this.x - ring.x, this.height + RADIUS - 2.25) < 1.28
      ) {
        this.branch = ring
        this.launch = false
        this.x -= ring.x
        this.carryAcross(ring.deckStart - this.d)
        this.shortcuts++
        this.emit('shortcut', this)
      }
    }
    if (this.d >= course.checkpoints[this.checkpoint + 1]) {
      this.checkpoint++
      this.emit('checkpoint', this)
    }
  }
}
