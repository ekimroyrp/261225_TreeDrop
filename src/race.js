import { RADIUS, at, clamp, obstacleX, shortcut } from './course.js'

export const STEP = 1 / 120
export const INTRO = 5.9
export const DROP = 0.61
export const GRAVITY = 14.6
export const DROP_HEIGHT = 0.5 * GRAVITY * DROP * DROP
const JUMP_SPEED = 7.5
export const JUMP_HEIGHT = (JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY)
const idle = { steer: 0, drive: 0 }

export class Race {
  constructor(course, emit = () => {}) {
    this.course = course
    this.emit = emit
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
      hit: 0,
      hitObstacle: null,
      air: false,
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
    return at(this.frame, this.x, this.height + RADIUS)
  }
  get gap() {
    return this.course.gaps.find((g) => this.d >= g.d && this.d < g.end)
  }
  jump() {
    if (this.phase !== 'race' || this.air || this.frame.loop) return
    this.vy = JUMP_SPEED
    this.air = true
    this.emit('jump', this)
  }
  skip() {
    if (this.phase === 'intro' || this.phase === 'return') this.enter('drop')
    else if (this.phase === 'fall' || this.phase === 'break') this.respawn()
  }
  respawn() {
    this.place(this.course.checkpoints[this.checkpoint])
    this.enter('return')
  }
  fall() {
    const f = this.frame
    const p = this.position
    // Keep the tumble out on the room side of the tree and clear of the lower coils.
    const out = p.clone().setY(0).normalize()
    const flight = 0.52 + Math.sqrt(Math.max(0, p.y - 0.5)) * 0.22
    const velocity = f.forward
      .clone()
      .setY(0)
      .normalize()
      .multiplyScalar(this.speed * 0.75)
    velocity.addScaledVector(out, Math.max(5, (54 - p.clone().setY(0).length()) / flight))
    velocity.y = 1.35
    this.tumble = { p, out, velocity, flight, g: (2 * (p.y - 0.5 + velocity.y * flight)) / (flight * flight) }
    this.crashes++
    this.enter('fall')
  }
  tumbleAt(t) {
    const b = this.tumble
    const p = b.p.clone().addScaledVector(b.velocity, t)
    p.y -= 0.5 * b.g * t * t
    return p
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
    const oldD = this.d
    const slope = clamp(-f.forward.y, -0.42, 0.46)
    const targetSpeed = 9.45 + slope * 5 + (input.drive > 0 ? 2.75 : 4.8) * input.drive
    this.speed += (targetSpeed - this.speed) * dt * (input.drive < 0 ? 2.8 : 1.5)
    if (f.loop) this.speed = Math.max(this.speed, 8.9)
    if (this.branch) this.speed = Math.max(16.8, this.speed)
    this.d += this.speed * dt
    this.roll += (this.speed * dt) / RADIUS
    const guide = this.branch ? 0.48 : clamp((4.1 - f.width) / 2.7, 0, 1)
    const steer = input.steer * (1 - 0.76 * guide)
    this.vx += (steer * 5.25 - this.vx - this.x * guide * 4.5) * dt * (this.air ? 5 : 11)
    this.x += this.vx * dt
    this.lean += (this.vx * dt) / RADIUS
    this.hit = Math.max(0, this.hit - dt)
    if (this.air) {
      this.height += this.vy * dt - 0.5 * GRAVITY * dt * dt
      this.vy -= GRAVITY * dt
      if (this.height <= 0) {
        this.air = false
        this.height = 0
        this.vy = 0
        this.emit('land', this)
      }
    }
    if (this.d >= course.length) {
      this.d = course.length
      this.enter('finish')
      return
    }
    // Low curbs absorb a graze. Holding a direction takes the marble over the lip.
    const limit = f.width / 2 - 0.13
    const abs = Math.abs(this.x)
    if (abs > limit - 0.44 && !this.air) {
      if (Math.abs(input.steer) < 0.45 || f.loop) {
        this.x = clamp(this.x, -limit + 0.44, limit - 0.44)
        this.vx *= -0.2
      } else this.vx *= 0.86
    }
    if (abs > limit + 0.15) {
      this.fall()
      return
    }
    const gap = this.gap
    if (gap && !this.air && this.d > gap.d + 0.48 && gap.end - this.d > 0.36) {
      this.fall()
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
        this.x -= ring.x
        this.shortcuts++
        this.emit('shortcut', this)
      }
    }
    if (this.branch && this.d >= this.branch.end) this.branch = null
    if (this.d >= course.checkpoints[this.checkpoint + 1]) {
      this.checkpoint++
      this.emit('checkpoint', this)
    }
  }
}
