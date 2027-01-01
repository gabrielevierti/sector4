#!/usr/bin/env python3
"""Draws the ground materials of the 3D scene (tex/): asphalt, grass, gravel, concrete, tyre wall and a large-scale map.

Everything is generated from numbers: no photographs, no third-party images. All tiles repeat without a seam.

  python3 tools/make_textures.py        # needs numpy, scipy, pillow
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tex")
R = np.random.default_rng(4)
G = lambda a, s: gaussian_filter(a, s, mode="wrap")
N01 = lambda a: (a - a.min()) / (a.max() - a.min())


def fbm(n, beta=1.6, lo=0, hi=1e9, seed=0):
    """Tileable noise with a power spectrum 1/f^beta, zero mean and unit deviation"""
    r = np.random.default_rng(seed); f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n
    a = np.where((f >= max(1, lo)) & (f <= hi), np.maximum(f, 1) ** (-beta), 0); a[0, 0] = 0
    x = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * a).real; return (x - x.mean()) / x.std()


def cells(n, k, jitter=.95, seed=1):
    """Distance to the first and second nearest stone, and which stone it is, on a torus"""
    r = np.random.default_rng(seed); g = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2) + .5 + (r.random((k * k, 2)) - .5) * jitter) / k * n
    t = cKDTree(g % n, boxsize=n); q = np.stack(np.meshgrid(np.arange(n) + .5, np.arange(n) + .5), -1).reshape(-1, 2); d, i = t.query(q, 2, workers=-1)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), i[:, 0].reshape(n, n), k * k


def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; m = 1 / np.sqrt(dx * dx + dy * dy + 1); return -dx * m, -dy * m


def save(name, rgb, q=86):
    Image.fromarray((np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name + ".jpg"), quality=q, subsampling=0, optimize=True); print(name, os.path.getsize(os.path.join(OUT, name + ".jpg")) // 1024, "KB")


def even(c, k=70):
    """Removes the large-scale differences inside a tile, which would show when it repeats"""
    l = np.stack([G(c[..., i], k) for i in range(3)], -1); return c / l * c.mean((0, 1))


srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)


def asphalt(n=1024):
    """1.3 m of race track seen as a photographer sees it: dark, even, with a very fine grain. The file is a multiplier around
    0.5, so the colour is decided in the shader and no stain can show when the tile repeats"""
    r = np.random.default_rng(8); a1, a2, i, m = cells(n, 230, seed=3); b1, b2, j, m2 = cells(n, 120, seed=6)
    fine = fbm(n, .15, 90, 420, seed=2) * .5 + fbm(n, .6, 40, 200, seed=4) * .32; dome = np.clip((a2 - a1) / 3.0, 0, 1) ** .7 * (r.random(m)[i] - .35)
    H = G(fine * .34 + dome * .55, .6); d = .5 + .050 * fine + .060 * dome
    tip = (r.random(m2)[j] < .055) * np.clip(1 - b1 / 2.6, 0, 1); d += tip * (.10 + .22 * r.random(m2)[j]); pit = (r.random(m2)[j] > .955) * np.clip(1 - b1 / 3.0, 0, 1); d -= pit * .17
    d = G(d, .5); d = d - G(d, 30) + .5; save("asphalt_c", np.stack([d] * 3, -1), 82)
    nx, ny = normal(H - G(H, 12), .62); save("asphalt_n", np.stack([nx * .5 + .5, ny * .5 + .5, np.clip(.74 + .05 * fine - .16 * tip, 0, 1)], -1), 80)


def grass(n=1024):
    """3 m of mown grass, blade by blade"""
    s = 2; N = n * s; col = np.zeros((N, N, 3), np.float32); hgt = np.zeros((N, N), np.float32); r = np.random.default_rng(12); dens = fbm(n, 1.5, 2, 30, seed=13); hue = fbm(n, 1.5, 2, 18, seed=14); dry = fbm(n, 1.6, 2, 12, seed=15)
    im = Image.new("RGB", (N, N), (30, 34, 18)); hi = Image.new("L", (N, N), 0); D, Hd = ImageDraw.Draw(im), ImageDraw.Draw(hi)
    base = fbm(N // 2, .6, 20, seed=16); soil = Image.fromarray(np.clip(np.stack([38 + base * 9, 36 + base * 8, 20 + base * 5], -1), 0, 255).astype(np.uint8)).resize((N, N)); im.paste(soil)
    total = 125000
    for t in range(total):
        z = t / total; x, y = r.random(2) * N; u, v = int(x / s) % n, int(y / s) % n
        if dens[v, u] < -2 and r.random() < .6: continue
        L = (13 + 20 * r.random()) * s * .72; a = r.random() * 6.283; bend = (r.random() - .5) * .9; w = 1.5 * s * (.55 + .5 * r.random()); lit = .34 + .66 * z ** 1.3; d = np.clip(dry[v, u] * .10 + .20 + (r.random() - .5) * .5, 0, 1); hh = hue[v, u] * .05 + (r.random() - .5) * .18
        c = np.array([106, 132, 56]) * (1 - d) + np.array([168, 156, 92]) * d; c = c * lit * (1 + hh); c[1] *= 1 + hh * .3; c = tuple(int(q) for q in np.clip(c, 0, 255)); g = int(60 + 190 * z)
        p = [(x + np.cos(a + bend * e) * L * e, y + np.sin(a + bend * e) * L * e) for e in (0, .35, .7, 1)]
        for ox in ((0, -N, N) if min(q[0] for q in p) < 4 or max(q[0] for q in p) > N - 4 else (0,)):
            for oy in ((0, -N, N) if min(q[1] for q in p) < 4 or max(q[1] for q in p) > N - 4 else (0,)):
                Q = [(q[0] + ox, q[1] + oy) for q in p]; D.line(Q[:3], fill=c, width=max(1, round(w))); D.line(Q[2:], fill=c, width=max(1, round(w * .6))); Hd.line(Q[:3], fill=g, width=max(1, round(w))); Hd.line(Q[2:], fill=g, width=max(1, round(w * .6)))
    a = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255; H = np.asarray(hi.resize((n, n), Image.LANCZOS), np.float32) / 255; ao = np.clip(.62 + .6 * (H - G(H, 5)), .35, 1.2); a *= ao[..., None]; save("grass_c", even(a, 60), 80)
    nx, ny = normal(G(H, .7), 1.4); save("grass_n", np.stack([nx * .5 + .5, ny * .5 + .5, .72 + .25 * (1 - H)], -1), 76)


def gravel(n=1024):
    """1.6 m of gravel trap: rounded stones 10 to 35 mm in three layers"""
    H = np.zeros((n, n)); C = np.full((n, n, 3), .06); r = np.random.default_rng(21); pal = np.array([[.46, .41, .34], [.38, .36, .33], [.52, .48, .42], [.30, .28, .25], [.44, .37, .29], [.58, .55, .50]])
    for l, (k, base) in enumerate([(120, .0), (74, .28), (52, .5)]):
        d1, d2, i, m = cells(n, k, seed=31 + l); keep = r.random(m)[i] < [1, .66, .40][l]; rad = n / k * .52; q = np.clip(d1 / rad, 0, 1.4); e = np.clip((d2 - d1) / rad * 1.3, 0, 1) * np.clip(1.5 - q, 0, 1) * 1.05; e = np.clip(G(e, 1.3), 0, 1); dome = np.sqrt(np.clip(1 - (1 - e) ** 2, 0, 1)); h = base + dome * (.42 + .2 * r.random(m)[i]); u = keep & (e > .10) & (h > H)
        t = pal[r.integers(0, len(pal), m)] * (.72 + .5 * r.random((m, 1))); H = np.where(u, h, H); C = np.where(u[..., None], t[i], C)
    C = C * (1 + .10 * fbm(n, 1, 20, seed=40))[..., None]; ao = np.clip(.45 + 1.0 * (H - G(H, 7)) + .28 * H, .22, 1.15); C = C * ao[..., None]; save("gravel_c", srgb(even(np.clip(C, 0, 1), 60) * .95), 80)
    nx, ny = normal(G(H, .8), 3.4); save("gravel_n", np.stack([nx * .5 + .5, ny * .5 + .5, np.full((n, n), .86)], -1), 76)


def concrete(n=512):
    """3 m of cast concrete: stains, pores, faint streaks"""
    v = .36 + .035 * fbm(n, 1.7, 1, seed=51) + .02 * fbm(n, .5, 20, seed=52); streak = G(fbm(n, 1.1, 3, 90, seed=53), (34, 1.1)); v += .05 * streak / streak.std() * .6; p = fbm(n, .1, 60, seed=54); v = np.where(G(p, .8) > .95, v * .62, v)
    save("concrete_c", srgb(np.stack([v * 1.02, v, v * .96], -1)), 84)


def macro(n=1024):
    """40 m of surface at large scale. R: tone of the asphalt, G: cracks and joints, B: patches in the grass, also used for the clouds"""
    tone = N01(np.clip(fbm(n, 1.35, 1, 200, seed=61), -2.6, 2.6)); d1, d2, i, m = cells(n, 9, seed=62); wob = fbm(n, 1.3, 3, 120, seed=63) * 5; yy, xx = np.mgrid[0:n, 0:n]; e = map_coordinates(d2 - d1, [yy + wob, xx + np.roll(wob, 300, 0)], order=1, mode="wrap"); on = map_coordinates(N01(fbm(n, 1.6, 1, 8, seed=64)), [yy, xx], order=0)
    cr = np.clip(1 - e / 1.7, 0, 1) * np.clip((on - .48) * 5, 0, 1) * (.6 + .4 * N01(fbm(n, .8, 4, seed=66))); gr = N01(np.clip(fbm(n, 1.75, 1, 120, seed=65), -2.4, 2.4)); save("macro", np.stack([tone, cr, gr], -1), 84)


def tyres(n=512):
    """Tyre wall, 2.4 m wide and 1.2 m high: three rows of stacked tyres seen from the front, strapped"""
    H, W = n // 2, n; y, x = np.mgrid[0:H, 0:W]; c = np.zeros((H, W)); g = np.zeros((H, W)); nx = 4; rx = W / nx
    u = (x % rx) / rx * 2 - 1; rows = 6; v = (y / H * rows) % 1; edge = np.sqrt(np.clip(1 - u * u, 0, 1)); tread = np.clip(np.sin(v * np.pi), 0, 1) ** .35; c = .030 + .055 * edge * tread; rib = (np.sin(u * 40 / (edge + .25)) > .55) * .010; c += rib * tread; r = np.random.default_rng(71); c *= (.75 + .5 * r.random((rows, nx)))[(y / H * rows).astype(int) % rows, (x / rx).astype(int) % nx]
    c *= 1 + .10 * np.random.default_rng(72).standard_normal((H, W)); save("tyres_c", srgb(np.stack([c * 1.03, c, c * .98], -1)), 84)


def reliefs(n=512):
    """tex/pbr.jpg: eight materials one under the other, read by the page as the layers of one texture. R, G: slope of the surface, B: height, low in the
    joints, which also says how dark and how rough a point is. Order: cut stone, clay tiles, slates, cast concrete, rock, steel, tyre wall, bark"""
    r = np.random.default_rng(90); yy, xx = np.mgrid[0:n, 0:n]; fine = fbm(n, .5, 30, seed=91); mid = fbm(n, 1.3, 4, 90, seed=92); big = fbm(n, 1.7, 1, 12, seed=93); out = []
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    def put(h, k, b):  # h: height, k: how steep, b: what goes in the third channel
        nx, ny = normal(G(h, .6), k); b = b - b.mean() + .5; out.append(np.stack([nx * .5 + .5, ny * .5 + .5, np.clip(b, 0, 1)], -1))
    # cut stone, 3.2 x 3.04 m, eight courses of blocks of different length with chipped edges
    h = np.zeros((n, n)); t = np.zeros((n, n)); wx = xx + 2.2 * mid; wy = yy + 1.6 * np.roll(mid, 99, 1); R_ = 8; rh = n / R_; row = np.floor(wy / rh).astype(int) % R_; fy = np.abs((wy / rh) % 1 - .5) * rh
    for q in range(R_):
        cut = np.cumsum(r.uniform(.72, 1.3, 4)); cut = cut / cut[-1] * n + r.uniform(0, n); m = row == q; d = np.full((n, n), 1e9); idx = np.zeros((n, n), int)
        for c, v in enumerate(np.sort(cut % n)): e = np.abs((wx - v + n / 2) % n - n / 2); d = np.minimum(d, e); idx += ((wx % n) > v).astype(int)
        edge = np.minimum(d, rh / 2 - fy); a = ss(1.0, 5.2, edge); tone = r.uniform(-.13, .13, 9)[idx % 4]; lift = r.uniform(.8, 1.15, 9)[idx % 4]; h[m] = (a * lift)[m]; t[m] = tone[m]
    hh = h * 2.2 + .30 * mid * h + .16 * fine * h; put(hh, .80, .5 * h + .05 * mid + .035 * fine + t * h)
    # clay tiles, 8 x 8: round backs, each row lies on the one below
    u = xx / n * 8; v = yy / n * 8; fu, fv = u % 1, v % 1; iu, iv = u.astype(int) % 8, v.astype(int) % 8; j = r.uniform(-1, 1, (8, 8))[iv, iu]; back = np.sqrt(np.clip(1 - ((fu - .5) / .40) ** 2, 0, 1)); gut = -.35 * (1 - ((np.abs(fu - .5) - .5) / .16) ** 2).clip(0, 1); lip = 1 - .42 * fv + .05 * j; lip = np.where(fv < .05, lip * fv / .05, lip)
    h = np.where(back > 0, back * lip, gut * .6); put(h * 9 + .25 * fine + .5 * mid * .3, .55, .42 * np.clip(h, -.3, 1) + .05 * mid + .04 * fine + .06 * j)
    # slates, 8 x 8, staggered
    u = xx / n * 8 + .5 * (np.floor(v) % 2); fu = u % 1; iu = u.astype(int) % 8; j = r.uniform(-1, 1, (8, 8))[iv, iu]; side = ss(.0, .05, np.minimum(fu, 1 - fu)); low = ss(.0, .05, fv); h = side * low * (1 - .55 * fv + .18 * j); put(h * 4.5 + .35 * mid * .5 + .22 * fine, .55, .40 * h + .06 * mid + .05 * fine + .05 * j)
    # cast concrete, 2.4 m: two boards of formwork, the holes of the ties, bubbles of air
    u = xx / n * 2; fu = np.abs(u % 1 - .5); fvv = np.abs(yy / n * 2 % 1 - .5); seam = ss(.497, .490, np.maximum(fu, fvv)); ty = np.hypot((xx / n * 4 % 1 - .5) * 1, (yy / n * 4 % 1 - .5) * 1); hole = ss(.020, .034, ty); d1, d2, c, m = cells(n, 46, seed=95); keep = r.random(m)[c] < .30; rad = r.uniform(.8, 2.9, m)[c]; pit = np.where(keep, ss(rad * .35, rad, d1), 1); d1, d2, c, m = cells(n, 130, seed=96); pit = pit * np.where(r.random(m)[c] < .16, ss(.3, 1.5, d1), 1); grain = .05 * np.sin(yy / n * 6.2832 * 34 + mid * 1.2)
    h = seam * .5 + hole * .9 + pit * .7; put(h * 2.0 + .16 * fine + .32 * mid * .5 + grain, .55, .13 * seam + .25 * hole + .24 * pit + .050 * mid + .04 * fine + .05 * big)
    # rock: broken faces, cracks, weathering
    h = np.zeros((n, n))
    for k, w, z in ((5, 1.0, 101), (11, .55, 102), (26, .24, 103)):
        g = np.stack([fbm(n, 1.5, 2, 60, seed=z + 20), fbm(n, 1.5, 2, 60, seed=z + 30)]) * 9; d1, d2, c, m = cells(n, k, seed=z); rr = np.random.default_rng(z); a = rr.uniform(-1, 1, (m, 3)); f = a[c, 0] + (a[c, 1] * np.sin(xx / n * 6.2832 * k * .5) + a[c, 2] * np.cos(yy / n * 6.2832 * k * .5)) * .35; e = map_coordinates(d2 - d1, [yy + g[0], xx + g[1]], order=1, mode="wrap"); f = map_coordinates(f, [yy + g[0], xx + g[1]], order=1, mode="wrap"); h += w * (f * .55 + 1.1 * ss(0, 7, e))
    h += .30 * fbm(n, 1.5, 3, 200, seed=110); h = h / h.std(); put(h * 4.2 + .55 * fine, .42, .5 + .16 * (h - G(h, 26)) + .05 * h + .05 * fine)
    # steel: rolled, zinc flowers, long scratches, small dents
    d1, d2, c, m = cells(n, 40, seed=121); fl = r.uniform(-1, 1, m)[c]; sc = G(fbm(n, .2, 40, seed=122), (.5, 24)); sc /= sc.std(); scr = ss(1.7, 2.6, sc); de = G((r.random((n, n)) > .99985).astype(float), 7); de /= de.max(); put(-de * 7 - scr * .7 + .05 * fine + .5 * big, .42, .5 + .035 * fl - .16 * scr - .10 * de + .04 * mid + .02 * fine)
    # tyre wall, 2.4 x 2.4 m: four stacks, twelve tyres each
    u = xx / n * 4 % 1 * 2 - 1; v = yy / n * 12 % 1; rnd = np.sqrt(np.clip(1 - u * u * .98, 0, 1)); bulge = np.clip(np.sin(v * np.pi), 0, 1) ** .42; rib = ss(.25, .6, np.abs((np.arcsin(np.clip(u, -1, 1)) * 7.5 + .35 * np.sign(v - .5) * np.abs(v - .5) * 4) % 1 - .5) * 2); put((rnd * 13 + bulge * 3.6 + rib * .8 * rnd) + .15 * fine, .55, .30 * rnd * bulge + .13 * bulge + .07 * rib + .03 * fine)
    # bark: plates split along the trunk
    gx = fbm(n, 1.4, 2, 50, seed=131) * 8; yy2 = yy * .30; q = np.random.default_rng(132); k = 26; pts = q.random((k * 8, 2)) * [n, n * .30]; t = cKDTree(pts, boxsize=[n, n * .30]); d, c = t.query(np.stack([((xx + gx) % n).ravel(), (yy2 % (n * .30 - 1e-6)).ravel()], -1), 2); e = (d[:, 1] - d[:, 0]).reshape(n, n); pl = q.uniform(-1, 1, len(pts))[c[:, 0]].reshape(n, n); f2 = G(fbm(n, .7, 10, seed=133), (7, .7)); f2 /= f2.std(); h = ss(0, 7, e) * (1 + .22 * pl) + .10 * f2; put(h * 5 + .2 * fine, .55, .42 * h + .05 * f2 + .03 * fine)
    save("pbr", np.concatenate(out, 0), 87)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); asphalt(); gravel(); concrete(); macro(); tyres(); reliefs(); grass()
