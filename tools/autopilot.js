// A bot that plays the game, for headless balance tests:
//   b3d run . --frames 9000 --skip-draw --seed 1 --eval "$(cat tools/autopilot.js)" --watch "log" --every 9000
// It plans a cheap path to the next star below (or straight down), one button at a time.
// BOT = 'down' ignores the stars.
globalThis.BOT = globalThis.BOT || 'stars'
globalThis.log = []
title(); state = 'play'
let botT = 0, lastLevel = 1
readInput = () => {
  if (p.t > 0 || ++botT % 6) return { held: -1, press: -1 }
  if (level != lastLevel) { log.push('L' + lastLevel + ' cleared, air ' + air); lastLevel = level }
  if (!open(p.x, p.d + 1, p.z) && p.d < 0) return { held: -1, press: 4 }
  let goal = BOT == 'down' ? null : things.filter((h) => h.kind == STAR && h.d >= p.d && h.d - p.d < 30).sort((a, b) => a.d - b.d)[0]
  if (!goal) return { held: -1, press: 4 }
  let cost = (x, d, z) => { let c = cell(x, d, z); return c == WALL ? 1e9 : c == 0 || c == STAR ? 0.05 : c == HARDB ? HARD_HITS - thingAt(x, d, z).dmg : 1 }
  let dist = {}, from = {}, key = (x, d, z) => x + ',' + d + ',' + z, todo = [[0, p.x, p.d, p.z]]
  dist[key(p.x, p.d, p.z)] = 0
  while (todo.length) {
    todo.sort((a, b) => a[0] - b[0])
    let [c0, x, d, z] = todo.shift()
    if (x == goal.x && d == goal.d && z == goal.z) break
    let nexts = [[0, 1, 0, 4], ...dirs.map(([a, b], i) => [a, 0, b, i])]
    if (d > 0 && open(x, d + 1, z)) nexts = nexts.slice(0, 1)
    for (let [a, b, c, k] of nexts) {
      let n = [x + a, d + b, z + c], v = c0 + cost(...n), q = key(...n)
      if (n[1] > goal.d || v > 1e8 || !(v < (dist[q] ?? 1e9))) continue
      dist[q] = v; from[q] = [key(x, d, z), k]; todo.push([v, ...n])
    }
  }
  let q = key(goal.x, goal.d, goal.z), k = 4, me = key(p.x, p.d, p.z)
  while (from[q] && q != me) { k = from[q][1]; q = from[q][0] }
  return { held: k < 4 && open(p.x + dirs[k][0], p.d, p.z + dirs[k][1]) ? k : -1, press: k }
}
