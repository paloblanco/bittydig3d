// BITTY DIG 3D
// palo blanco games. A 3D take on Bitty Dig (PICO-8, LOWREZJAM 2023).
//
// Dig down a 7 x 7 x 100 well. Every dig costs 1 air, and so does every 3 seconds.
// Digging a block clears its whole color group. Stars give air. Hard blocks take 4 hits.
// Arrows: walk, or dig sideways.  O: dig down.  X: hop up a step, or dig up.
//
// Cells are (x, d, z): d is depth, 0 at the surface and growing downward. The camera looks
// along +z, so +x is screen left (see dirs).

// ---------- tuning ----------
const W = 7, DEPTH = 100
const STEP = 8              // frames to walk, fall or climb one block
const HOVER = 8             // frames you hang at the top of a hop
const RECOIL = 8            // frames a dig takes
const BUFFER = 8            // frames a press is remembered while you're busy
const AIR_MAX = 100, AIR_STAR = 25, AIR_CRUSH = 20
const AIR_TIME = 180        // frames per air point lost just by breathing
const STAR_EVERY = 20       // one star in every this many layers
const HARD_HITS = 4
const SHAKE = 30            // frames a hard block or star wobbles before it falls
const CRUSH_FALL = 2        // a hard block that falls this far breaks what it lands on
// hard blocks around each star, by level: [how many, how far out]
const HARD = [[4, 1], [6, 1], [10, 1], [14, 2], [20, 2], [26, 2]]
const CAM_DIST = 14, CAM_FOV = 0.11
const LOOK_DOWN = 1.5       // the camera aims this far below you
const SEE_UP = 9            // layers above you that are drawn at all
const SEE_DOWN = 24         // stars and hard blocks are shown down to this far below

// ---------- things to experiment with (also in the pause menu) ----------
let colors = 6              // block colors. 6 in 3D makes groups about as big as 4 did in 2D
let above = 'hide'          // blocks above you on the camera's side: 'hide' (cutaway), 'ghost' (the
                            // nearest two layers see-through) or 'solid'
let glass = false           // see-through blocks below you as well
let tilt = 50               // camera angle, degrees down from level
let heavy = true            // hard blocks and stars fall when undermined, as in the 2D cart

// ---------- cells ----------
const GOAL = 7, HARDB = 8, STAR = 9, WALL = 99
const T_GOAL = 49, T_WALL = 50, T_RIM = 51
const V_FALL = 3, V_STAR = 4, V_HARD = 5
const FLASH = [12, 13, 14, 15, 11, 9]
const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]   // button 0-3 (left, right, up, down) as [x, z]

let grid, tiles             // what's in each cell, and the tile that draws it
let things                  // hard blocks and stars: { kind, x, d, z, dmg, fall, t, state }
let mNear, mGhost, mWall    // maps: normal blocks, see-through blocks, the well's walls
let viewD, viewZ            // the player cell the maps were last split for
let p, air, airT, level = 1, state, stT = 0, best, camY, fx, words, hurtT, want

let at = (x, d, z) => x + W * (z + W * d)
function cell(x, d, z) {
  if (x < 0 || x >= W || z < 0 || z >= W) return WALL
  return d < 0 || d > DEPTH ? 0 : grid[at(x, d, z)]
}
let open = (x, d, z) => { let c = cell(x, d, z); return c == 0 || c == STAR }
let yOf = (d) => DEPTH - d    // world height of the bottom of layer d

function _init() {
  mNear = map_new(W, DEPTH + 1, W)
  mGhost = map_new(W, DEPTH + 1, W)
  mWall = map_new(W + 2, DEPTH + 1, W + 1)
  map_set_pos(mWall, [-1, 0, 0])
  map_box(mWall, 0, 0, 0, W + 1, DEPTH, W, T_WALL)
  map_box(mWall, 0, DEPTH, 0, W + 1, DEPTH, W, T_RIM)
  map_box(mWall, 1, 0, 0, W, DEPTH, W - 1, 0)
  best = (load() || { best: 0 }).best
  setMenu()
  title()
}

function setMenu() {
  let cyc = (list, v, b) => list[mod(list.indexOf(v) + (b == 0 ? -1 : 1), list.length)]
  let item = (i, label, fn) => menuitem(i, label(), (b) => { fn(b); menuitem(i, label()); return true })
  item(1, () => 'Colors: ' + colors, (b) => { colors = cyc([4, 5, 6], colors, b); if (state != 'over') startLevel() })
  item(2, () => 'Above: ' + above, (b) => { above = cyc(['hide', 'ghost', 'solid'], above, b); splitView(true) })
  item(3, () => 'Glass: ' + (glass ? 'on' : 'off'), () => { glass = !glass })
  item(4, () => 'Tilt: ' + tilt, (b) => { tilt = cyc([45, 50, 55, 60], tilt, b) })
  item(5, () => 'Heavy: ' + (heavy ? 'fall' : 'float'), () => { heavy = !heavy })
}

// ---------- level ----------
function makeLevel() {
  grid = new Uint8Array(W * W * (DEPTH + 1))
  tiles = new Uint8Array(grid.length)
  things = []
  for (let i = 0; i < W * W * DEPTH; i++) grid[i] = 1 + flr(rnd(colors))
  for (let i = W * W * DEPTH; i < grid.length; i++) { grid[i] = GOAL; tiles[i] = T_GOAL }
  for (let c = 15; c < DEPTH; c += STAR_EVERY) {
    let x = flr(rnd(W)), z = flr(rnd(W)), d = c - 3 + flr(rnd(7))
    addThing(STAR, x, d, z)
    let [n, r] = HARD[min(level, HARD.length) - 1]
    n += flr(rnd(3)) - 1
    for (let tries = 0; n > 0 && tries < 200; tries++) {
      let off = () => flr(rnd(2 * r + 1)) - r
      let hx = x + off(), hz = z + off(), hd = d + off()
      let c = cell(hx, hd, hz)
      if (c > 0 && c < GOAL) { addThing(HARDB, hx, hd, hz); n-- }
    }
  }
  // a block's tile has a line only where the next block is another color
  for (let d = 0; d < DEPTH; d++) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    let c = grid[at(x, d, z)]
    if (c >= GOAL) continue
    tiles[at(x, d, z)] = 1 + (c - 1) * 8 + (cell(x + 1, d, z) != c ? 1 : 0) +
      (cell(x, d - 1, z) != c ? 2 : 0) + (cell(x, d, z + 1) != c ? 4 : 0)
  }
}

function addThing(kind, x, d, z) {
  things.push({ kind, x, d, z, dmg: 0, fall: 0, t: 0, state: 'rest' })
  grid[at(x, d, z)] = kind
}

function startLevel() {
  makeLevel()
  p = { x: 3, d: -4, z: 3, px: 3, pd: -4, pz: 3, act: 'stand', t: 0, yaw: 0.5, dig: null, walk: 0 }
  airT = 0; fx = []; words = []; hurtT = 0; want = null
  camY = yOf(p.d)
  splitView(true)
}

// Blocks above you and nearer the camera would hide you: they go in the see-through map.
// Rebuilt only when you change layer or row, and only for the layers that can change.
function splitView(all) {
  if (!all && viewD == p.d && viewZ == p.z) return
  let d0 = 0, d1 = DEPTH
  if (!all) { d0 = max(0, min(viewD, p.d) - SEE_UP - 1); d1 = min(DEPTH, max(viewD, p.d) + 1) }
  viewD = p.d; viewZ = p.z
  for (let d = d0; d <= d1; d++) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) showCell(x, d, z)
}

function inFront(d, z) { return above != 'solid' && d < p.d && z <= p.z }

function showCell(x, d, z) {
  let c = grid[at(x, d, z)]
  let t = c >= 1 && c <= GOAL && d >= p.d - SEE_UP ? tiles[at(x, d, z)] : 0
  let g = inFront(d, z)
  let near = g ? 0 : t, ghost = g && d >= p.d - 2 ? t : 0, y = DEPTH - d
  if (mget(mNear, x, y, z) != near) mset(mNear, x, y, z, near)
  if (mget(mGhost, x, y, z) != ghost) mset(mGhost, x, y, z, ghost)
}

function clearCell(x, d, z) { grid[at(x, d, z)] = 0; showCell(x, d, z) }

// ---------- digging ----------
function dig(x, d, z) {
  let c = cell(x, d, z)
  if (c == WALL || c == 0) return false
  air--
  sfx(7)
  hit(x, d, z)
  return true
}

function hit(x, d, z) {
  let c = cell(x, d, z)
  if (c == HARDB) {
    let h = thingAt(x, d, z)
    h.t0 = 6
    if (++h.dmg >= HARD_HITS) breakThing(h)
  } else if (c >= 1 && c <= GOAL) {
    // clear every touching block of the same color, popping outward from the hit
    let todo = [[x, d, z, 0]]
    clearCell(x, d, z)
    for (let i = 0; i < todo.length; i++) {
      let [a, b, e, n] = todo[i]
      fx.push({ x: a, d: b, z: e, c: c == GOAL ? 10 : FLASH[c - 1], t: -n * 2 })
      for (let [i1, j1, k1] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        if (cell(a + i1, b + j1, e + k1) != c) continue
        clearCell(a + i1, b + j1, e + k1)
        todo.push([a + i1, b + j1, e + k1, n + 1])
      }
    }
  }
}

let thingAt = (x, d, z) => things.find((h) => h.x == x && h.d == d && h.z == z)

function breakThing(h) {
  grid[at(h.x, h.d, h.z)] = 0
  things.splice(things.indexOf(h), 1)
  if (h.kind == HARDB) fx.push({ x: h.x, d: h.d, z: h.z, c: 6, t: 0 })
}

// ---------- hard blocks and stars ----------
function updateThings() {
  for (let h of [...things]) {
    if (!things.includes(h)) continue    // broken by another one this frame
    if (h.t0 > 0) h.t0--
    if (h.kind == STAR && h.x == p.x && h.z == p.z && h.d == p.d) { getStar(h); continue }
    if (h.state == 'rest') {
      h.t = 0
      if (heavy && h.d < DEPTH && cell(h.x, h.d + 1, h.z) == 0) h.state = 'shake'
    } else if (h.state == 'shake') {
      if (cell(h.x, h.d + 1, h.z) != 0) h.state = 'rest'
      else if (++h.t > SHAKE) dropOne(h)
    } else if (--h.t <= 0) {         // falling: just finished a block
      if (cell(h.x, h.d + 1, h.z) == 0 && h.d < DEPTH) dropOne(h)
      else {
        h.state = 'rest'
        if (h.kind == HARDB && h.fall >= CRUSH_FALL) {
          sfx(7)
          if (cell(h.x, h.d + 1, h.z) != GOAL) hit(h.x, h.d + 1, h.z)
          if (++h.dmg >= HARD_HITS) breakThing(h)
        }
        h.fall = 0
      }
    }
  }
}

function dropOne(h) {
  if (h.x == p.x && h.z == p.z && h.d + 1 == p.d) {   // onto your head
    if (h.kind == STAR) getStar(h)
    else {
      breakThing(h)
      air -= AIR_CRUSH; hurtT = 30
      say('-' + AIR_CRUSH, 8)
      sfx(9)
      freeze(10)
    }
    return
  }
  h.state = 'fall'; h.t = STEP; h.fall++
  grid[at(h.x, h.d, h.z)] = 0
  h.d++
  grid[at(h.x, h.d, h.z)] = h.kind
}

function getStar(h) {
  breakThing(h)
  air = min(AIR_MAX, air + AIR_STAR)
  say('+' + AIR_STAR, 12)
  sfx(8)
}

function say(s, c) { words.push({ s, c, x: p.x + 0.5, y: yOf(p.d) + 1.4, z: p.z + 0.5, t: 0 }) }

// ---------- the player: one action at a time, always ending on a cell ----------
// Swapped out by tools/autopilot.js. held: a direction 0-3 or -1; press: a button 0-5 or -1.
let readInput = () => {
  let held = -1, press = -1
  for (let i = 0; i < 4; i++) if (btn(i)) held = i
  for (let i = 0; i < 6; i++) if (btnp(i)) press = i
  return { held, press }
}

function go(x, d, z, act) {
  p.px = p.x; p.pd = p.d; p.pz = p.z
  p.x = x; p.d = d; p.z = z
  p.act = act; p.t = STEP
}

function tryWalk(b) {
  let [dx, dz] = dirs[b]
  p.yaw = yaw_to(dx, dz)
  if (!open(p.x + dx, p.d, p.z + dz)) return false
  go(p.x + dx, p.d, p.z + dz, 'walk')
  return true
}

function updatePlayer() {
  let { held, press } = readInput()
  if (press >= 0) want = { b: press, t: BUFFER }
  else if (want && --want.t <= 0) want = null

  if (p.t > 0) p.t--
  if (p.act == 'walk') p.walk++
  if (p.t > 0 && p.act != 'hover') return

  if (p.act == 'hop') { p.act = 'hover'; p.t = HOVER; p.pd = p.d }
  if (p.act == 'hover') {
    if (held >= 0 && tryWalk(held)) return
    if (p.t > 0) return
  }
  p.px = p.x; p.pd = p.d; p.pz = p.z
  if (open(p.x, p.d + 1, p.z)) { go(p.x, p.d + 1, p.z, 'fall'); return }
  p.act = 'stand'
  if (state != 'play') return

  if (held >= 0 && tryWalk(held)) { want = null; return }
  if (!want) return
  let b = want.b
  want = null
  if (b < 4) {
    let [dx, dz] = dirs[b]
    if (!tryWalk(b) && dig(p.x + dx, p.d, p.z + dz)) recoil([dx, 0, dz])
  } else if (b == 4) {
    if (dig(p.x, p.d + 1, p.z)) recoil([0, -1, 0])
  } else if (open(p.x, p.d - 1, p.z)) go(p.x, p.d - 1, p.z, 'hop')
  else if (dig(p.x, p.d - 1, p.z)) recoil([0, 1, 0])
}

function recoil(v) { p.act = 'dig'; p.t = RECOIL; p.dig = v }

// where the player is drawn, between cells
function playerPos() {
  let k = p.act == 'walk' || p.act == 'fall' || p.act == 'hop' ? p.t / STEP : 0
  return [lerp(p.x, p.px, k) + 0.5, yOf(lerp(p.d, p.pd, k)), lerp(p.z, p.pz, k) + 0.5]
}

// ---------- game flow ----------
function title() { state = 'title'; level = 1; air = AIR_MAX; startLevel(); music(4) }

function _update() {
  stT++
  let any = [0, 1, 2, 3, 4, 5].some((i) => btnp(i))
  if (state == 'title') {
    camY = yOf((stT * 0.03) % (DEPTH - 12))
    if (any) { state = 'play'; stT = 0; camY = yOf(-4); music(0) }
    return
  }
  if (state == 'over') { if (any && stT > 45) title(); return }
  if (state == 'clear') {
    if (stT > 100) { level++; startLevel(); state = 'play'; stT = 0; music(0) }
    return
  }
  if (++airT >= AIR_TIME) { airT = 0; air-- }
  updatePlayer()
  updateThings()
  splitView()
  for (let f of fx) f.t++
  fx = fx.filter((f) => f.t < 22)
  for (let q of words) q.t++
  words = words.filter((q) => q.t < 45)
  if (hurtT > 0) hurtT--
  camY += (playerPos()[1] - LOOK_DOWN - camY) * 0.15
  if (p.d > DEPTH + 2) { state = 'clear'; stT = 0; music(-1); sfx(10) }
  else if (air < 0) {
    state = 'over'; stT = 0; music(-1); sfx(9)
    if (depth() > best) { best = depth(); save({ best }) }
  }
}

let depth = () => (level - 1) * DEPTH + mid(0, p.d, DEPTH)

// ---------- drawing ----------
function camera() {
  let a = tilt / 360
  cam_set_fov(CAM_FOV)
  return [W / 2, camY, W / 2 - 0.5, a]
}

// a world point on the screen (the camera always looks along +z, tilted down)
function project(x, y, z) {
  let [tx, ty, tz, a] = camera(), r = a * 2 * Math.PI
  let s = Math.sin(r), c = Math.cos(r)
  let dy = y - ty, dz = z - tz
  let f = CAM_DIST + dz * c - dy * s, u = dy * c + dz * s
  let k = 128 / Math.tan(CAM_FOV * Math.PI) / f
  return [128 - (x - tx) * k, 128 - u * k]
}

function _draw() {
  bg(0)
  let [tx, ty, tz, a] = camera()
  if (hurtT > 0) tx += sin(hurtT / 6) * 0.12
  cam_orbit([tx, ty, tz], 0, -a, CAM_DIST)
  let demo = state == 'title'          // nothing is cut away on the title screen
  fog(0, CAM_DIST + 3, CAM_DIST + 13)
  outline(0)
  map(mWall)
  if (glass && !demo) fillp(0.6, -1)
  map(mNear)
  fillp()

  // hard blocks and stars
  let lookD = DEPTH - camY
  for (let h of things) {
    if (h.d < lookD - SEE_UP || h.d > lookD + SEE_DOWN) continue
    let front = !demo && inFront(h.d, h.z)
    // a cut-away hard block still shows when it's about to land on you
    if (front && above == 'hide' && h.kind == HARDB && !(h.state != 'rest' && h.x == p.x && h.z == p.z)) continue
    let x = h.x + 0.5, z = h.z + 0.5, y = yOf(h.d) + (h.state == 'fall' ? h.t / STEP : 0)
    if (h.state == 'shake') x += sin(h.t / 5) * 0.06
    if (h.kind == STAR) drawStar(x, y, z, h, demo)
    else {
      if (front) fillp(0.75, -1)
      else if (h.t0 > 0) fillp(0.6, 7)
      vox(V_HARD + h.dmg, x, y, z)
      fillp()
    }
  }
  if (!demo && above == 'ghost') { fillp(0.85, -1); map(mGhost); fillp() }
  fog()
  for (let f of fx) drawPop(f)
  if (!demo) drawPlayer()
  outline()
  drawHud()
}

// a star shows through whatever hides it, with a line up to your layer over its column
function drawStar(x, y, z, h, demo) {
  let far = h.d - (demo ? 0 : p.d)
  silhouette(10, far < 12 ? 1 : 0.5)
  outline(0)
  vox(V_STAR, x, y, z, 0, time() * 0.4)
  outline()
  if (!demo && far > 1) line3(x, y + 1, z, x, yOf(p.d) + 0.05, z, 10)
  silhouette()
  outline(0)
}

function drawPop(f) {
  let x = f.x + 0.5, y = yOf(f.d) + 0.5, z = f.z + 0.5
  if (f.t < 0) cube(x, y, z, 0.98, f.c)
  else if (f.t < 3) cube(x, y, z, 1, 7)
  else {
    let k = (f.t - 3) / 19
    for (let i = 0; i < 4; i++) {
      let a = i / 4 + f.x * 0.13 + f.z * 0.21
      cube(x + cos(a) * k * 0.9, y + k * 0.9 - k * k * 1.8, z + sin(a) * k * 0.9, 0.24 * (1 - k), i % 2 ? 7 : f.c)
    }
  }
}

function drawPlayer() {
  let [x, y, z] = playerPos()
  let v = 0, pitch = 0, sy = 1
  if (p.act == 'walk') v = [1, 0, 2, 0][flr(p.walk / 4) % 4]
  if (p.act == 'fall' || p.act == 'hop' || p.act == 'hover') v = V_FALL
  if (p.act == 'dig') {
    let k = p.t > 4 ? 0.22 : p.t / 20
    x += p.dig[0] * k; y += p.dig[1] * k * 0.5; z += p.dig[2] * k
    if (p.dig[1]) sy = p.dig[1] < 0 ? 1 - k : 1 + k
    else pitch = -k * 0.25
  }
  if (hurtT > 0 && hurtT % 6 < 3) fillp(0.6, 7)
  silhouette(8)
  outline(0, false)
  vox(v, x, y, z, pitch, p.yaw, 0, 0.95, 0.95 * sy, 0.95)
  silhouette()
  fillp()
  outline(0)
}

function drawHud() {
  if (state == 'title') {
    printc('BITTY DIG', 40, 8, 9, 3)
    printc('3D', 74, 10, 8, 3)
    printc('by palo blanco', 112, 7, 2)
    printc('arrows: walk + dig', 160, 7, 0)
    printc('O: dig down    X: hop + dig up', 174, 7, 0)
    if (flr(time() * 2) % 2 == 0) printc('press any button', 206, 10, 0)
    if (best) printc('best ' + best + ' m', 236, 6, 0)
    return
  }
  for (let q of words) {
    let [x, y] = project(q.x, q.y + q.t * 0.02, q.z)
    print(q.s, x - textw(q.s) / 2, y - 5, q.c, 7)
  }
  // air: a number and a bar, red when low
  let a = max(0, air), low = air <= 20 && time() * 4 % 2 < 1
  rectfill(4, 4, 32, 18, low ? 8 : 7)
  print('' + a, 18 - textw('' + a) / 2, 7, low ? 7 : 28)
  rectfill(36, 8, 138, 14, 0)
  rect(36, 8, 138, 14, 7)
  if (a) rectfill(37, 9, 37 + a, 13, air <= 20 ? 8 : 12)
  let s = depth() + ' m'
  print(s, 252 - textw(s), 6, 7, 0)
  s = 'level ' + level
  print(s, 252 - textw(s), 18, 6, 0)

  // how far down each star is
  if (state == 'play') for (let h of things) {
    let far = h.d - p.d
    if (h.kind != STAR || far < 2 || far > SEE_DOWN) continue
    let [x, y] = project(h.x + 0.5, yOf(h.d) + 0.5, h.z + 0.5)
    if (y < 250) print('' + far, x + 9, y - 4, 10, 0)
  }
  if (state == 'over') {
    printc('GAME OVER', 96, 7, 8, 2)
    printc('depth ' + depth() + ' m', 126, 7, 1)
    printc('best ' + best + ' m', 140, 10, 1)
  }
  if (state == 'clear') printc('LEVEL ' + (level + 1), 100, 8, 9, 3)
}
