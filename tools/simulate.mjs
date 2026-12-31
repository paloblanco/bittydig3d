// Plays whole games with the bot in plain Node (the engine's drawing and sound stubbed), for balance.
//   node tools/simulate.mjs [games] [colors] [stars|down]
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('..', import.meta.url))
const [games = 20, cols = 6, bot = 'stars'] = process.argv.slice(2)
let seed = 1, T = 0
const rnd = (n) => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * n }
const noop = () => 0
const api = { rnd, flr: Math.floor, min: Math.min, max: Math.max, abs: Math.abs, mod: (a, b) => ((a % b) + b) % b,
  mid: (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c)), lerp: (a, b, t) => a + (b - a) * t,
  time: () => T / 60, sin: noop, cos: noop, yaw_to: noop, btn: noop, btnp: noop, sfx: noop, music: noop, save: noop, load: () => null,
  map_new: noop, map_box: noop, map_set_pos: noop, mset: noop, mget: noop, menuitem: noop, freeze: noop }
const src = readFileSync(dir + 'main.js', 'utf8'), pilot = readFileSync(dir + 'tools/autopilot.js', 'utf8')
const run = new Function(...Object.keys(api), 'BOT_', 'COLORS_', 'tick', `${src}
globalThis.BOT = BOT_; colors = COLORS_; _init(); ${pilot}
let digs = 0, crush = 0, frames = 0, gone = 0, first = null
const dig0 = dig; dig = (...a) => { let r = dig0(...a); if (r) digs++; return r }
const count = () => { let n = 0; for (let g of grid) if (g) n++; return n }
while (state != 'over' && frames < 60 * 1800 && level < 12) {
  let a = air; tick(); _update(); frames++
  if (a - air >= AIR_CRUSH) crush++
  // invariants: every thing sits in the cell the grid says, and the player is never inside a block
  for (let h of things) if (grid[at(h.x, h.d, h.z)] != h.kind) throw Error('grid out of step at ' + JSON.stringify(h))
  if (state == 'play' && !open(p.x, p.d, p.z)) throw Error('player inside a block')
}
return { depth: depth(), level, secs: frames / 60, digs, crush }`)
const all = []
for (let g = 0; g < games; g++) { seed = g * 7919 + 1; T = 0; all.push(run(...Object.values(api), bot, +cols, () => T++)) }
const avg = (k) => (all.reduce((s, r) => s + r[k], 0) / all.length).toFixed(1)
console.log(`${bot}, ${cols} colors, ${games} games: depth ${avg('depth')} m (min ${Math.min(...all.map((r) => r.depth))}, max ${Math.max(...all.map((r) => r.depth))}), ${avg('secs')} s, digs per 100 m ${(100 * avg('digs') / avg('depth')).toFixed(0)}, crushed ${avg('crush')}x`)
