import { GameAudio } from './audio.js'
import { createCourse, clamp } from './course.js'
import { GLASS_SPEED, Race, STEP } from './race.js'

const $ = (id) => document.getElementById(id)
const audio = new GameAudio()
const input = { drive: 0, steer: 0 }
const keys = new Set()
let stickId = null,
  world,
  race,
  playing = false,
  paused = false,
  started = false
let elapsed = 0,
  lastTime,
  debt = 0,
  messageEnd = 0
const course = createCourse()
const recordKey = 'treedrop.best.1'

function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
let sound = read('treedrop.audio') !== 'off'
let best = Number(read(recordKey)) || Infinity
function timeText(s) {
  if (!Number.isFinite(s)) return '--:--.--'
  const n = Math.floor(s * 100)
  const two = (x) => String(x).padStart(2, '0')
  return two(Math.floor(n / 6000)) + ':' + two(Math.floor(n / 100) % 60) + '.' + two(n % 100)
}
function showBest() {
  document.querySelectorAll('.best').forEach((e) => (e.textContent = timeText(best)))
}
showBest()
function icon(id, name, label) {
  const el = $(id)
  el.querySelector('use').setAttribute('href', '#' + name)
  el.setAttribute('aria-label', label)
  el.title = label
}
function soundIcon() {
  icon('audio', sound ? 'soundIcon' : 'muteIcon', sound ? 'Mute sound' : 'Enable sound')
}
soundIcon()
$('audio').onclick = () => {
  sound = !sound
  audio.sync(sound)
  audio.play('click')
  save('treedrop.audio', sound ? 'on' : 'off')
  soundIcon()
}
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('fullscreen').hidden = true
  }
}
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement
  icon('fullscreen', full ? 'shrink' : 'expand', full ? 'Exit full screen' : 'Full screen')
})

for (let i = 0; i < 68; i++) {
  const mote = document.createElement('i')
  const val = (k, v) => mote.style.setProperty('--' + k, v)
  val('size', 0.7 + Math.random() * 2.2 + 'px')
  val('offset', -Math.random() * 18 + 's')
  val('life', 5 + Math.random() * 13 + 's')
  val('alpha', (0.2 + Math.random() * 0.64).toFixed(2))
  mote.style.left = Math.random() * 100 + '%'
  mote.style.top = Math.random() * 110 + '%'
  $('motes').appendChild(mote)
}

function toast(message, duration) {
  $('notice').textContent = message
  messageEnd = elapsed + duration
}

function raceEvent(name, r) {
  audio.play(name)
  if (name === 'checkpoint')
    toast('Checkpoint  ' + r.checkpoint + ' / ' + (course.checkpoints.length - 1), 1.3)
  if (name === 'shortcut') toast('Shortcut!', 1.25)
  if (name === 'hit') toast('Slowed down', 0.8)
  if (name === 'fall' || name === 'intro') toast('', 0)
  if (name === 'return') toast(r.checkpoint ? 'Checkpoint ' + r.checkpoint : 'Try again', 1.45)
  if (name === 'won') {
    const faster = r.elapsed < best
    if (faster) {
      best = r.elapsed
      if (!save(recordKey, best)) $('bestLabel').textContent = 'Session best'
      showBest()
    }
    $('resultLabel').textContent = faster ? 'New personal best' : 'Run complete'
    $('finalTime').textContent = timeText(r.elapsed)
    $('summary').textContent =
      r.shortcuts +
      ' / ' +
      course.rings.length +
      ' shortcuts  ·  ' +
      r.crashes +
      ' ' +
      (r.crashes === 1 ? 'fall' : 'falls')
  }
}

const stick = $('stick'),
  thumb = stick.querySelector('i')
function center() {
  stickId = null
  input.drive = input.steer = 0
  thumb.style.transform = ''
}
function clear() {
  center()
  keys.clear()
}
function moveStick(e) {
  if (stickId !== e.pointerId) return
  const box = stick.getBoundingClientRect()
  let x = e.clientX - box.left - box.width / 2,
    y = e.clientY - box.top - box.height / 2
  const span = box.width * 0.32
  const length = Math.max(span, Math.hypot(x, y))
  x /= length
  y /= length
  const adjust = (n) => Math.sign(n) * clamp((Math.abs(n) - 0.085) / 0.85, 0, 1)
  input.steer = adjust(x)
  input.drive = adjust(-y)
  thumb.style.transform = 'translate(' + x * span + 'px,' + y * span + 'px)'
}
stick.onpointerdown = (e) => {
  if (stickId !== null) return
  stickId = e.pointerId
  stick.setPointerCapture(e.pointerId)
  moveStick(e)
}
stick.onpointermove = moveStick
stick.onlostpointercapture = stick.onpointercancel = (e) => {
  if (e.pointerId === stickId) center()
}
$('jump').onpointerdown = (e) => {
  e.preventDefault()
  race?.jump()
}
$('skip').onclick = () => race?.skip()

function updateHUD() {
  const { phase, d, age } = race
  $('pause').hidden = phase === 'won'
  $('skip').hidden = !race.canSkip
  $('hud').hidden = !['drop', 'race', 'return', 'finish'].includes(phase)
  if (phase === 'won' && age > 2.7 && !$('result').open) {
    audio.setMusic(false)
    $('result').showModal()
    return
  }
  if ($('hud').hidden) return
  if (messageEnd < elapsed && $('notice').textContent) $('notice').textContent = ''
  $('time').textContent = timeText(race.elapsed)
  const progress = (d / course.length) * 100
  $('progress').firstElementChild.style.width = progress + '%'
  $('progress').setAttribute('aria-valuenow', Math.round(progress))
  const gap = course.gaps.find((g) => g.d > d - 0.42 && g.d < d + 17)
  const ramp = course.ramps.find((r) => r.end > d && r.d < d + 13)
  let hint = '',
    hot = false
  if (!race.air) {
    if (
      !race.branch &&
      race.speed < GLASS_SPEED + 0.7 &&
      (!gap || gap.d > d + 6) &&
      course.glass.some((span) => d >= span.d - 8 && d < span.end)
    ) {
      hint = 'Speed up on glass'
      hot = true
    } else if (gap) {
      hot = gap.d - d < clamp(race.speed - (gap.end - gap.d) - 0.45, 0.72, 5.15)
      hint = hot ? 'Jump now' : 'Gap ahead'
    } else if (ramp) {
      hint = 'Shortcut ramp  ↗'
    } else if (d < 14 && phase === 'race') {
      hint = matchMedia('(any-pointer: coarse)').matches
        ? 'Push up to accelerate'
        : 'W  Accelerate   ·   A D  Steer   ·   Space  Jump'
    }
  }
  if (hint !== $('cue').textContent) $('cue').textContent = hint
  $('cue').classList.toggle('hot', hot)
}

function frame(now) {
  if (!playing || paused) return
  const ms = lastTime ? Math.max(0, now - lastTime) : 0
  lastTime = now
  if (ms) world.adapt(ms)
  debt += Math.min(ms * 0.001, 0.25)
  if (stickId === null) {
    const key = (a, b) => Number(keys.has(a) || keys.has(b))
    input.drive = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown')
    input.steer = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft')
  }
  while (debt >= STEP) {
    race.step(STEP, input)
    debt -= STEP
    elapsed += STEP
  }
  updateHUD()
  world.render(race, elapsed)
  audio.update(race)
  if (!$('result').open) animation = requestAnimationFrame(frame)
}
let animation = 0
function run() {
  cancelAnimationFrame(animation)
  audio.setMusic(true)
  lastTime = 0
  paused = false
  animation = requestAnimationFrame(frame)
}
function pause() {
  if (!playing || paused || race.phase === 'won') return
  paused = true
  cancelAnimationFrame(animation)
  clear()
  audio.update(null)
  audio.setMusic(false)
  $('paused').showModal()
}
function resume() {
  if (!paused) return
  $('paused').close()
  audio.sync(sound)
  run()
}
function start(skip = false) {
  clear()
  audio.sync(sound)
  audio.play('click')
  playing = true
  $('menu').hidden = true
  $('paused').close()
  $('result').close()
  document.activeElement.blur()
  debt = elapsed = 0
  race.start(skip)
  run()
}
function menu() {
  playing = paused = started = false
  cancelAnimationFrame(animation)
  audio.update(null)
  audio.setMusic(false)
  clear()
  $('paused').close()
  $('result').close()
  $('menu').hidden = false
  $('pause').hidden = $('skip').hidden = $('hud').hidden = true
}
$('help').onclick = () => $('guide').showModal()
$('gotIt').onclick = document.querySelector('.close').onclick = () => $('guide').close()
$('pause').onclick = pause
$('resume').onclick = resume
$('paused').oncancel = (e) => {
  e.preventDefault()
  resume()
}
$('result').oncancel = (e) => {
  e.preventDefault()
  menu()
}
document.querySelectorAll('.restart').forEach((button) => (button.onclick = () => start(true)))
document.querySelectorAll('.exit').forEach((button) => (button.onclick = menu))
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
  if (!playing) {
    if ((e.code === 'Space' || e.code === 'Enter') && document.activeElement === document.body && !e.repeat) {
      e.preventDefault()
      $('play').click()
    }
    return
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault()
    pause()
    return
  }
  if (e.code === 'Space') {
    e.preventDefault()
    if (e.repeat) return
    if (race.canSkip) race.skip()
    else race.jump()
  }
  if (e.code.startsWith('Arrow')) e.preventDefault()
  keys.add(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
window.addEventListener('resize', () => {
  if (!world) return
  world.resize()
  if (paused || $('result').open) world.render(race, elapsed)
})
window.addEventListener('pagehide', (e) => {
  if (e.persisted) return
  cancelAnimationFrame(animation)
  audio.dispose()
  world?.dispose()
})

const ready = import('./world.js')
  .then(async ({ createWorld }) => {
    world = await createWorld($('world'), course)
    race = new Race(course, raceEvent)
    world.render(race, 0)
    return true
  })
  .catch((error) => {
    console.error(error)
    $('problem').hidden = false
    $('play').disabled = true
    $('play').querySelector('span').textContent = 'Unavailable'
    return false
  })
$('reload').onclick = () => location.reload()
$('play').onclick = async () => {
  if (started) return
  started = true
  audio.sync(sound)
  $('play').querySelector('span').textContent = 'Loading…'
  if (!(await ready)) return
  $('play').querySelector('span').textContent = 'Play'
  $('guide').close()
  start()
}
