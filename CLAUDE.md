# bitty dig 3d: a BLOCKO3D game

A `b3d` project folder (`b3d docs`, `b3d api <name>`). README.md has the rules and the tools.

- `grid` (cell contents, indexed by x, depth, z) is the truth; the maps are only a picture of it. Always change
  blocks with `clearCell` / `showCell`, never `mset` directly.
- `d` is depth, growing downward; world y is `yOf(d)`. The camera looks along +z, so +x is screen left.
- `splitView` moves blocks above the player on the camera's side out of `mNear` (hidden, or into `mGhost`).
- Hard blocks and stars are `things`, drawn as vox. Each always owns exactly one grid cell; `tools/simulate.mjs` checks that.
- 6 colors is deliberate: average group size 3.3 blocks, against 3.2 for 4 colors in the 2D cart (4 in 3D gives 9.4).
- tiles/, vox/ come from `tools/gen_assets.py`; index.html, the game .js, sw.js, manifest and icons from `tools/publish.sh`.
