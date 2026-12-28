#!/usr/bin/env python3
"""Makes www/img/body3d.bin: the 3D pehlwan (mesh, skin weights, fist shape, muscle map) used by js/body3d.js.

  npm pack makehuman-data && tar xzf makehuman-data-*.tgz
  python3 apps/akhada/tools/bake-body.py package apps/akhada/www/img/body3d.bin

The human is the MakeHuman base mesh with its shape targets. MakeHuman publishes both as CC0 (public domain) since 2020:
https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html
Needs numpy only.
"""
import json, struct, sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
names = sorted(json.load(open(f'{src}/src/json/targets/target-list.json'))['targets'])
model = json.load(open(f'{src}/public/data/models/human_full_size.json'))
V = np.array(model['vertices'], float).reshape(-1, 3)
targets = np.memmap(f'{src}/public/data/targets/targets.bin', dtype=np.int16, mode='r', shape=(len(names), V.size))
T = 'data/targets/'
SHAPE = {  # target → amount
    'macrodetails/caucasian-male-young': 0.5, 'macrodetails/asian-male-young': 0.25, 'macrodetails/african-male-young': 0.25,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.8, 'macrodetails/universal-male-young-averagemuscle-maxweight': 0.12,
    'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.7,
}
for k, a in SHAPE.items(): V += np.array(targets[names.index(T + k + '.target')], float).reshape(-1, 3) * 0.001 * a

# ---------- faces: body + eyeballs (the other parts are fitting helpers) ----------
F = np.array(model['faces']).reshape(-1, 10)
mats = [m['DbgName'] for m in model['materials']]
part = lambda *n: F[np.isin(F[:, 5], [mats.index(x) for x in n])][:, 1:5]
quads = np.vstack([part('body'), part('helper-l-eye', 'helper-r-eye')])
eyes = np.unique(part('helper-l-eye', 'helper-r-eye'))

# ---------- skeleton: joint = middle of its marker vertices ----------
J = lambda n: V[model['metadata']['joint_pos_idxs'][n]].mean(0)
P = {'pelvis': J('spine05____head'), 'spine': J('spine03____head'), 'chest': J('spine02____head'), 'neck': J('neck01____head'), 'head': J('head____head'), 'top': J('head____tail')}
for s, m in (('l', 'R'), ('r', 'L')):  # the app's mirror view: 'l' is on the screen's left = the figure's own right side (-x)
    P[s + 'clav'] = J(f'clavicle.{m}____head'); P[s + 's'] = J(f'upperarm01.{m}____head'); P[s + 'e'] = J(f'lowerarm01.{m}____head')
    P[s + 'w'] = J(f'wrist.{m}____head'); P[s + 'f'] = J(f'finger3-1.{m}____head'); P[s + 'f2'] = J(f'finger2-1.{m}____head'); P[s + 'f5'] = J(f'finger5-1.{m}____head')
    P[s + 'h'] = J(f'upperleg01.{m}____head'); P[s + 'k'] = J(f'lowerleg01.{m}____head'); P[s + 'a'] = J(f'foot.{m}____head'); P[s + 't'] = J(f'foot.{m}____tail')
torso = np.linalg.norm((P['ls'] + P['rs']) / 2 - (P['lh'] + P['rh']) / 2)
BONES = ['pelvis', 'spine', 'chest', 'neck', 'head'] + [s + b for s in 'lr' for b in ('clav', 'ua1', 'ua2', 'fa1', 'fa2', 'hand', 'th1', 'th2', 'sh', 'foot')]
def bone_of(n):
    n = n.replace('____head', '')
    s = 'l' if '.R' in n else 'r'
    for key, b in (('upperarm01', 'ua1'), ('upperarm02', 'ua2'), ('lowerarm01', 'fa1'), ('lowerarm02', 'fa2'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'), ('clavicle', 'clav'), ('shoulder', 'clav'), ('upperleg01', 'th1'), ('upperleg02', 'th2'), ('lowerleg', 'sh'), ('foot', 'foot'), ('toe', 'foot')):
        if n.startswith(key): return BONES.index(s + b)
    for key, b in (('root', 'pelvis'), ('spine05', 'pelvis'), ('pelvis', 'pelvis'), ('spine04', 'spine'), ('spine03', 'spine'), ('spine02', 'chest'), ('spine01', 'chest'), ('breast', 'chest'), ('neck', 'neck')):
        if n.startswith(key): return BONES.index(b)
    return BONES.index('head')
bidx = np.array([bone_of(b['name']) for b in model['bones']])
SI = np.array(model['skinIndices']).reshape(-1, 4); SW = np.array(model['skinWeights'], float).reshape(-1, 4)
W = np.zeros((len(V), len(BONES)))
for c in range(4): np.add.at(W, (np.arange(len(V)), bidx[SI[:, c]]), SW[:, c])
W[eyes] = 0; W[eyes, BONES.index('head')] = 1
W /= W.sum(1, keepdims=True)

# ---------- fist: curl the finger bones around their own joints ----------
fist = V.copy()
bn = [b['name'] for b in model['bones']]
for m in 'LR':
    palm_n = None
    chain_dir = J(f'finger3-1.{m}____head') - J(f'wrist.{m}____head'); across = J(f'finger2-1.{m}____head') - J(f'finger5-1.{m}____head')
    axis = across / np.linalg.norm(across)
    # pick the turning direction that brings the finger tips towards the palm (the thumb side of the front of the hand)
    palm_n = np.cross(chain_dir, across); palm_n /= np.linalg.norm(palm_n)
    thumb = J(f'finger1-3.{m}____tail') - J(f'finger3-1.{m}____head')
    if palm_n @ thumb < 0: palm_n = -palm_n
    def rot(a, th):
        a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
        return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K
    sgn = 1 if (rot(axis, 0.3) @ chain_dir) @ palm_n > chain_dir @ palm_n else -1
    curl = {}
    def thumb_over(): # small search: base joint turns freely (up to about 60°), the other two only bend; the tip has to lie on the middle bones of the index and middle finger
        h = [J(f'finger1-{j}.{m}____head') for j in (1, 2, 3)] + [J(f'finger1-3.{m}____tail')]; thick = np.linalg.norm(h[3] - h[2]) * 0.62
        out = lambda q, f: q + (q - np.mean(curl[f], 0)) / np.linalg.norm(q - np.mean(curl[f], 0)) * thick
        i2, i3 = (curl[2][1] + curl[2][2]) / 2, (curl[3][1] + curl[3][2]) / 2; tip = out(i2 * 0.45 + i3 * 0.55, 3); knuckle = out(i2, 2) - (i3 - i2) * 0.9
        hinge = np.cross(h[1] - h[0], h[3] - h[2]); hinge = np.cross(h[2] - h[1], palm_n) if np.linalg.norm(hinge) < 1e-6 else hinge
        def pose(p):
            a = np.linalg.norm(p[:3]) + 1e-9; R1 = rot(p[:3] / a, a); ax = np.cos(p[5]) * hinge / np.linalg.norm(hinge) + np.sin(p[5]) * np.cross(hinge / np.linalg.norm(hinge), (h[2] - h[1]) / np.linalg.norm(h[2] - h[1])); R2, R3 = rot(ax, p[3]), rot(ax, p[4])
            q1 = h[0] + R1 @ (h[1] - h[0]); q2 = q1 + R1 @ R2 @ (h[2] - h[1]); return (R1, R2, R3), q2, q2 + R1 @ R2 @ R3 @ (h[3] - h[2])
        def cost(p): _, k, t = pose(p); L = thick; return ((t - tip) ** 2).sum() / L ** 2 + 0.5 * ((k - knuckle) ** 2).sum() / L ** 2 + 0.25 * (p[:3] ** 2).sum() + 0.1 * (p[3] ** 2 + p[4] ** 2) + 0.05 * p[5] ** 2 + 9 * max(0, np.linalg.norm(p[:3]) - 1.1) ** 2 + 9 * max(0, abs(p[3]) - 1) ** 2 + 9 * max(0, abs(p[4]) - 1.2) ** 2 + 9 * max(0, -p[3] * p[4])
        rng = np.random.default_rng(1); best = np.full(6, 1e-3); c = cost(best); step = 0.5
        for i in range(12000):
            q = best + rng.normal(size=6) * step; d = cost(q)
            if d < c: best, c = q, d
            if i % 1500 == 1499: step *= 0.5
        print('thumb', m, best.round(2), 'cost', round(c, 3)); return pose(best)[0]
    for f in (2, 3, 4, 5, 1): # the thumb comes last: it closes over the curled fingers
        if f == 1: TH = thumb_over()
        M = [np.eye(4)]
        for j in range(1, 4):
            h = J(f'finger{f}-{j}.{m}____head')
            if f == 1: R = TH[j - 1]
            else: R = rot(axis * sgn, (1.15, 1.45, 0.95)[j - 1])
            A = np.eye(4); A[:3, :3] = R; A[:3, 3] = h - R @ h
            M.append(M[-1] @ A)
        if f > 1: curl[f] = [(M[j] @ np.r_[J(f'finger{f}-{j}.{m}____head'), 1])[:3] for j in (1, 2, 3)] + [(M[3] @ np.r_[J(f'finger{f}-3.{m}____tail'), 1])[:3]]
        for j in range(1, 4):
            ids = [i for i, n in enumerate(bn) if n.startswith(f'finger{f}-{j}.{m}')]
            w = (np.isin(SI, ids) * SW).sum(1); k = w > 0
            fist[k] += ((np.c_[V[k], np.ones(k.sum())] @ M[j].T)[:, :3] - V[k]) * w[k, None]

# ---------- keep only used vertices, torso length = 1, feet on y = 0 ----------
used = np.unique(quads); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used)); quads = remap[quads]
floor = V[used][:, 1].min()
norm = lambda p: (p - np.array([0, floor, 0])) / torso
v, fv, w = norm(V[used]), norm(fist[used]), W[used]
P = {k: norm(p) for k, p in P.items()}
eye = np.isin(used, eyes)
tri = np.vstack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
n = np.zeros_like(v); fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
for c in range(3): np.add.at(n, tri[:, c], fn)
n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12

# ---------- muscle map ----------
MUS = ['chest', 'frontDelt', 'sideDelt', 'rearDelt', 'biceps', 'triceps', 'forearms', 'abs', 'obliques', 'traps', 'lats', 'rhomboids', 'lowerBack', 'glutes', 'abductors', 'quads', 'adductors', 'hamstrings', 'calves']
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
band = lambda x, a, b, s: sm(x, a - s, a + s) * (1 - sm(x, b - s, b + s))
M = np.zeros((len(v), len(MUS)))
def put(name, x): M[:, MUS.index(name)] = np.maximum(M[:, MUS.index(name)], x)
def around(a, b, fwd):
    """position along a limb (0..1 from a to b) and angle around it (degrees, 0 = fwd, 90 = away from the body)"""
    d = b - a; L = np.linalg.norm(d); d = d / L; u = (v - a) @ d / L
    f = fwd - d * (fwd @ d); f /= np.linalg.norm(f)
    o = np.cross(f, d); o *= np.sign(o[0] * (a[0] or 1)) or 1
    q = v - a - np.outer((v - a) @ d, d)
    return u, np.degrees(np.arctan2(q @ o, q @ f))
def ang(a, c, half, s=14): return 1 - sm(np.abs((a - c + 180) % 360 - 180), half - s, half + s)
fwd = np.array([0, 0, 1.0]); shy = (P['ls'][1] + P['rs'][1]) / 2; hy = (P['lh'][1] + P['rh'][1]) / 2
B = lambda *k: w[:, [i for i, b in enumerate(BONES) if any(b == x or (len(x) == 3 and b[:-1] == x) for x in k)]].sum(1)  # 'lua' = lua1 + lua2
yy = (v[:, 1] - hy) / (shy - hy)          # 0 = hips, 1 = shoulders
ax = np.abs(v[:, 0]); front = sm(n[:, 2], -0.1, 0.35); back = sm(-n[:, 2], -0.1, 0.35); zf = sm(v[:, 2] - P['spine'][2], -0.02, 0.12)
trunk = B('pelvis', 'spine', 'chest', 'lclav', 'rclav', 'neck')
shx = abs(P['rs'][0])
for s in 'lr':
    side = v[:, 0] * (1 if s == 'r' else -1); on = sm(side, -0.02, 0.03)
    arm = B(s + 'ua', s + 'clav'); u, a = around(P[s + 's'], P[s + 'e'], fwd)
    ua = B(s + 'ua', s + 'fa'); cap = band(u, -0.32, 0.44, 0.07) * sm(side, shx * 0.72, shx * 0.92)
    put('frontDelt', cap * ang(a, 25, 38) * on); put('sideDelt', cap * ang(a, 95, 36) * on); put('rearDelt', cap * ang(a, 165, 40) * on)
    put('biceps', ua * band(u, 0.36, 0.92, 0.06) * ang(a, -5, 62) * on); put('triceps', ua * band(u, 0.24, 0.9, 0.07) * ang(a, 172, 78) * on)
    u, a = around(P[s + 'e'], P[s + 'w'], fwd); put('forearms', B(s + 'fa', s + 'ua') * band(u, 0.06, 0.72, 0.16) * on)
    u, a = around(P[s + 'h'], P[s + 'k'], fwd); th = B(s + 'th', s + 'sh') * on
    put('quads', th * band(u, 0.12, 0.93, 0.06) * ang(a, 18, 66)); put('hamstrings', th * band(u, 0.24, 0.95, 0.06) * ang(a, 178, 62))
    put('adductors', th * band(u, 0.06, 0.62, 0.08) * ang(a, -82, 36)); put('abductors', B(s + 'th', 'pelvis', 'spine') * on * band(u, -0.22, 0.16, 0.06) * ang(a, 95, 42))
    u, a = around(P[s + 'k'], P[s + 'a'], fwd); put('calves', B(s + 'sh', s + 'th') * on * band(u, 0.06, 0.62, 0.08) * ang(a, 180, 100, 22))
trunkF, trunkB = trunk * front * zf, trunk * back
put('chest', np.clip(trunkF + 0.6 * B('lua', 'rua') * front, 0, 1) * band(yy, 0.62, 0.98, 0.04) * (1 - sm(ax, shx * 0.8, shx * 1.02)) * (0.35 + 0.65 * sm(ax, 0.0, 0.035)))
put('abs', trunkF * band(yy, 0.02, 0.6, 0.04) * (1 - sm(ax, 0.15, 0.2)))
put('obliques', trunk * band(yy, 0.12, 0.6, 0.09) * sm(ax, 0.16, 0.25) * sm(v[:, 2] - P['spine'][2], -0.16, -0.04))
diamond = 1 - sm(ax - np.interp(yy, [0.62, 0.98, 1.12, 1.3], [0.0, 0.26, 0.3, 0.1]), -0.03, 0.03)
put('traps', trunkB * band(yy, 0.64, 1.34, 0.04) * diamond); put('traps', trunk * band(yy, 1.0, 1.25, 0.04) * sm(ax, 0.05, 0.1) * (1 - sm(ax, 0.32, 0.4)) * sm(-n[:, 2] + n[:, 1], 0.1, 0.5))
put('rhomboids', trunkB * band(yy, 0.66, 0.92, 0.05) * band(ax, 0.05, 0.36, 0.05))
put('lats', np.clip(trunk + 0.5 * B('lua', 'rua'), 0, 1) * sm(-n[:, 2] + 0.45 * np.abs(n[:, 0]), 0.0, 0.4) * band(yy, 0.24, 0.86, 0.08) * sm(ax - np.interp(yy, [0.2, 0.45, 0.8], [0.06, 0.1, 0.2]), -0.03, 0.03) * sm(P['spine'][2] + 0.05 - v[:, 2], -0.06, 0.06))
put('lowerBack', trunkB * band(yy, 0.02, 0.5, 0.05) * (1 - sm(ax, 0.12, 0.18)))
put('glutes', np.clip(B('pelvis', 'spine', 'lth', 'rth'), 0, 1) * sm(-n[:, 2] + 0.25 * np.abs(n[:, 0]), -0.05, 0.35) * band(yy, -0.42, 0.06, 0.06) * sm(ax, 0.0, 0.05))
edge = np.vstack([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]]); edge = np.vstack([edge, edge[:, ::-1]])
deg = np.maximum(np.bincount(edge[:, 0], minlength=len(v)), 1)[:, None]
for _ in range(2):  # soft edges
    S = np.zeros_like(M); np.add.at(S, edge[:, 0], M[edge[:, 1]]); M = 0.45 * M + 0.55 * S / deg
M /= np.maximum(M.max(0), 1e-9)
M[eye] = 0

# ---------- write ----------
def top(A, k, scale):
    i = np.argsort(-A, 1)[:, :k]; x = np.take_along_axis(A, i, 1)
    if scale: x = x / np.maximum(x.sum(1, keepdims=True), 1e-9)
    return i.astype(np.uint8), np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
bi, bw = top(w, 4, True); mi, mw = top(M, 4, False)
q = lambda a: np.round(a * 8000).astype(np.int16)
hand = np.flatnonzero(np.abs(q(fv) - q(v)).max(1) > 2)
head = dict(v=1, verts=len(v), quads=len(quads), hand=len(hand), scale=8000, bones=BONES, muscles=MUS, joints={k: [round(float(c), 4) for c in p] for k, p in P.items()}, eyes=[int(np.flatnonzero(eye).min()), int(eye.sum())])
hj = json.dumps(head, separators=(',', ':')).encode(); hj += b' ' * (-(len(hj) + 4) % 4)
with open(out, 'wb') as f:
    f.write(struct.pack('<I', len(hj))); f.write(hj)
    for a in (q(v), quads.astype(np.uint16), hand.astype(np.uint16), q(fv[hand])): f.write(a.astype('<i2' if a.dtype == np.int16 else '<u2').tobytes())
    for a in (bi, bw, mi, mw): f.write(a.tobytes())
print(len(v), 'vertices', len(quads), 'quads', len(hand), 'hand; eyes', head['eyes']); print({k: x for k, x in head['joints'].items()})
print({m: int((M[:, i] > 0.5).sum()) for i, m in enumerate(MUS)})
