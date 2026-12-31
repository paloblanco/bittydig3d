#!/usr/bin/env python3
"""Writes tiles/, vox/ (and, given the original cart, sfx/ and music.txt).
   python3 tools/gen_assets.py [path/to/lrj23.p8]"""
import os, sys, glob
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CH = '0123456789abcdefghijklmnopqrstuv'
for d in ('tiles', 'vox', 'sfx'): os.makedirs(d, exist_ok=True)

def w(path, s):
    with open(path, 'w') as f: f.write(s)
def rows(g): return '\n'.join(''.join(r) for r in g)
def flat(c): return [[CH[c]] * 8 for _ in range(8)]

# ---- tiles ----
# Six block colors: (name, top, side, edge). The side is a darker shade, as there's no lighting.
COLORS = [('blue', 12, 28, 1), ('lavender', 13, 29, 2), ('pink', 14, 24, 2),
          ('peach', 15, 22, 20), ('green', 11, 27, 3), ('orange', 9, 25, 20)]
for f in glob.glob('tiles/*.txt'): os.remove(f)
def tile(n, name, top, side, bottom=None):
    w(f'tiles/{n:02d}-{name}.txt', f'name {name}\ntop\n{rows(top)}\nside\n{rows(side)}\nbottom\n{rows(bottom or side)}\n')
# Like the 2D cart, a block only draws an edge where its neighbor is another color, so groups
# read as one shape. Tile = 1 + color * 8 + bits; bit 1: +x differs, 2: above differs, 4: +z differs.
# (+x is screen left, +z is away from the camera.)
for i, (name, t, s, e) in enumerate(COLORS):
    for b in range(8):
        top, side = flat(t), flat(s)
        for k in range(8):
            if b & 1: top[k][7] = CH[e]; side[k][0] = CH[e]
            if b & 4: top[7][k] = CH[e]
            if b & 2: side[0][k] = CH[e]
        tile(1 + i * 8 + b, f'{name}-{b}', top, side)
chk = [[CH[10 if (x // 2 + y // 2) % 2 else 9] for x in range(8)] for y in range(8)]
tile(49, 'goal', chk, chk)
wall = [list(r) for r in ['iiiiiiii', 'iiiiihii', 'ihiiiiii', 'iiiiiiii', 'iiihiiii', 'iiiiiiih', 'ihiiiiii', 'iiiiiiii']]
tile(50, 'wall', wall, wall)
grass = [list(r) for r in ['bbbbbbbb', 'bb3bbbbb', 'bbbbbb3b', 'bbbbbbbb', 'b3bbbbbb', 'bbbb3bbb', 'bbbbbbbb', 'bbbbbbb3']]
gs = [list('bbbbbbbb'), list('b3bb3bb3'), list('3i33i33i')] + wall[3:]
tile(51, 'rim', grass, gs, wall)

# ---- vox ---- front is +z
for f in glob.glob('vox/*.txt'): os.remove(f)
def model(n, name, put):
    v = {}
    def box(x0, y0, z0, x1, y1, z1, c):
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                for z in range(z0, z1 + 1): v[x, y, z] = CH[c]
    put(box, v)
    s = f'name {name}\npivot 4 0 4\n'
    for y in range(8):
        s += f'y{y}\n' + '\n'.join(''.join(v.get((x, y, z), '.') for x in range(8)) for z in range(8)) + '\n'
    w(f'vox/{n:02d}-{name}.txt', s)

def digger(feet, arms):
    def put(box, v):
        box(1, 1, 2, 6, 5, 6, 8)            # body and face
        box(1, 1, 2, 6, 1, 2, 24)           # shaded back hem
        box(2, 3, 6, 2, 4, 6, 1); box(5, 3, 6, 5, 4, 6, 1)   # eyes
        box(0, 6, 1, 7, 6, 7, 9)            # hard hat brim, dome and lamp
        box(1, 7, 2, 6, 7, 6, 9)
        box(3, 7, 6, 4, 7, 6, 10)
        for x, z in feet: box(x, 0, z, x + 1, 0, z + 1, 7)
        for x, y, z in arms: box(x, y, z, x, y + 1, z + 1, 7)
    return put
model(0, 'digger',      digger([(1, 4), (5, 4)], [(0, 2, 4), (7, 2, 4)]))
model(1, 'digger-walk-a', digger([(1, 6), (5, 2)], [(0, 2, 2), (7, 2, 5)]))
model(2, 'digger-walk-b', digger([(1, 2), (5, 6)], [(0, 2, 5), (7, 2, 2)]))
model(3, 'digger-fall', digger([(1, 3), (5, 5)], [(0, 4, 4), (7, 4, 4)]))

def star(box, v):
    pic = ['...77...', '...aa...', 'aaaaaaaa', '.aaaaaa.', '..aaaa..', '..aaaa..', '.aa..aa.', '.a....a.']
    for r, line in enumerate(pic):
        for x, c in enumerate(line):
            if c != '.':
                for z in (3, 4): v[x, 7 - r, z] = c
model(4, 'air-star', star)

CRACKS = [[], [(3, 5), (4, 4), (3, 3), (3, 2), (4, 1)], [(5, 6), (6, 5), (2, 4), (1, 3), (2, 2)],
          [(1, 6), (2, 6), (6, 3), (5, 2), (6, 1), (5, 4)]]
for d in range(4):
    def put(box, v, d=d):
        box(0, 0, 0, 7, 7, 7, 5)
        for a in range(8):                  # light bevel on the top rim and the uprights
            for p in ((a, 7, 0), (a, 7, 7), (0, 7, a), (7, 7, a)): v[p] = CH[7]
            for p in ((0, a, 0), (7, a, 0), (0, a, 7), (7, a, 7)): v[p] = CH[6]
        for x in range(1, 7):
            for z in range(1, 7): v[x, 7, z] = CH[6]
        for k in range(1, d + 1):
            for a, b in CRACKS[k]:
                for p in ((a, 7, b), (a, b, 0), (a, b, 7), (0, b, a), (7, b, a)): v[p] = '0'
    model(5 + d, f'hard-{d}', put)

# ---- sounds and music, straight from the 2D cart ----
if len(sys.argv) > 1:
    cart = open(sys.argv[1]).read()
    names = {0: 'm-bass-1', 1: 'm-bass-2', 2: 'm-bass-3', 3: 'm-pad', 4: 'm-drums-1', 5: 'm-drums-2',
             6: 'm-drums-3', 7: 'dig', 8: 'air', 9: 'hurt', 10: 'jingle'}
    lines = [l for l in cart.split('__sfx__')[1].split('__music__')[0].split('\n') if len(l) == 168]
    for n, l in enumerate(lines):
        notes = [l[8 + i * 5:13 + i * 5] for i in range(32)]
        out = [f'{int(k[:2], 16)} {int(k[2], 16) & 7} {k[3]} {k[4]}' for k in notes]
        name = names.get(n, f'sfx-{n}')
        w(f'sfx/{n:02d}-{name}.txt', f'name {name}\nspeed {int(l[2:4], 16)} loop {int(l[4:6], 16)} {int(l[6:8], 16)}\n'
          '# pitch wave volume effect\n' + '\n'.join(out) + '\n')
    mus = ''
    for n, l in enumerate(x for x in cart.split('__music__')[1].split('\n') if len(x) == 11):
        fl, ch = int(l[:2], 16), [int(l[3 + i * 2:5 + i * 2], 16) for i in range(4)]
        mus += f'{n}: ' + ' '.join('-' if c & 64 else str(c) for c in ch)
        mus += ''.join(' ' + nm for b, nm in ((1, 'start'), (2, 'back'), (4, 'stop')) if fl & b) + '\n'
    w('music.txt', mus)
