# Bitty Dig 3D

A 3D version of [Bitty Dig](https://github.com/paloblanco/bittydig) (PICO-8, LOWREZJAM 2023), made in
[BLOCKO3D](https://github.com/paloblanco/blocko3d). Prototype.

Dig down a 7 x 7 x 100 well before your air runs out.

- **Arrows:** walk, or dig the block beside you. **O** (Z, space): dig down. **X**: hop up a block, or dig up.
- Every dig costs 1 air, and so does every 3 seconds. A dig clears the whole touching color group.
- Stars give 25 air. They show through the blocks, with a line up to your layer and the depth to go.
- Hard gray blocks take 4 hits. They and the stars fall when you dig under them; colored blocks never fall.
- A hard block on the head costs 20 air.

The pause menu (Enter) has switches to experiment with: number of colors, how blocks above you are drawn
(cut away, see-through, solid), glass blocks, camera tilt, and whether hard blocks and stars fall.

## Working on it

Code is `main.js`, with the tuning numbers at the top. `b3d serve .` plays it and reloads on save.

- `python3 tools/gen_assets.py [lrj23.p8]` writes the tiles and models (and the sounds and music, from the 2D cart).
- `node tools/simulate.mjs 60 6 stars` plays 60 games with a bot and prints averages, for balance.
- `sh tools/publish.sh` rebuilds the cart and the web build at the repo root.
