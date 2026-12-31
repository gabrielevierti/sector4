#!/usr/bin/env python3
"""Sea, lakes, rivers and the shape of the land around each circuit. Water: OpenStreetMap (© OpenStreetMap contributors, ODbL). Heights: Terrain Tiles
(Mapzen / AWS open data: SRTM, EU-DEM, NED and others). Writes data/land/<circuit>.json once per circuit.
Usage: land.py [--force] [circuit ...]      needs only the standard library"""
import json, math, os, struct, sys, time, urllib.request, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from buildings import ROOT, KN, ask, header, track, rings, area
TILE, Z = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png", 12
cache = {}

def png(b):                                                  # 8 bit RGB, not interlaced: all that these tiles use
    i, w, h, ch, d = 8, 0, 0, 3, b""
    while i < len(b):
        n, t = struct.unpack(">I4s", b[i:i + 8]); c = b[i + 8:i + 8 + n]; i += 12 + n
        if t == b"IHDR": w, h, _, ct = struct.unpack(">IIBB", c[:10]); ch = {2: 3, 6: 4}[ct]
        elif t == b"IDAT": d += c
    r, st, out, p = zlib.decompress(d), w * ch, [], bytearray(w * ch)
    for y in range(h):
        f = r[y * (st + 1)]; q = bytearray(r[y * (st + 1) + 1:(y + 1) * (st + 1)])
        for x in range(st):
            a = q[x - ch] if x >= ch else 0; u = p[x]; ul = p[x - ch] if x >= ch else 0
            if f == 1: q[x] = q[x] + a & 255
            elif f == 2: q[x] = q[x] + u & 255
            elif f == 3: q[x] = q[x] + (a + u) // 2 & 255
            elif f == 4:
                s = a + u - ul; pa, pb, pc = abs(s - a), abs(s - u), abs(s - ul); q[x] = q[x] + (a if pa <= pb and pa <= pc else u if pb <= pc else ul) & 255
        out.append([q[x * ch] * 256 + q[x * ch + 1] + q[x * ch + 2] / 256 - 32768 for x in range(w)]); p = q
    return out
def tile(x, y):
    if (x, y) not in cache:
        for i in range(5):
            try: cache[x, y] = png(urllib.request.urlopen(TILE.format(Z, x, y), timeout=60).read()); break
            except Exception as e: print("   tile:", str(e)[:80]); time.sleep(4 + 4 * i)
        else: cache[x, y] = None
    return cache[x, y]
def height(lat, lon):
    n = 2 ** Z * 256; X = (lon + 180) / 360 * n - .5; s = math.sin(math.radians(lat)); Y = (.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n - .5; i, j = math.floor(X), math.floor(Y); r = 0
    for a in (0, 1):
        for b in (0, 1):
            t = tile((i + a) // 256, (j + b) // 256)
            if t is None: return None
            r += t[(j + b) % 256][(i + a) % 256] * (X - i if a else 1 - X + i) * (Y - j if b else 1 - Y + j)
    return r

def chain(W):                                                # pieces of coast joined end to end, in their own direction: land on the left, water on the right
    W, out = [w for w in W if len(w) > 1], []
    while W:
        a = W.pop(0); go = True
        while go:
            go = False
            for i, b in enumerate(W):
                if b[0] == a[-1]: a = a + b[1:]
                elif b[-1] == a[0]: a = b + a[1:]
                else: continue
                W.pop(i); go = True; break
        out.append(a)
    return out

def enc(L): 
    x0, y0 = round(L[0][0]), round(L[0][1]); q = [x0, y0]
    for x, y in L[1:]: x, y = round(x), round(y); q += [x - x0, y - y0]; x0, y0 = x, y
    return q
def simple(L, near):                                         # fine beside the track, coarse far away
    out = [L[0]]; 
    for p in L[1:-1]:
        d = near(p); tol = 1.5 if d < 500 else 8 if d < 1500 else 40
        if math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > tol: out.append(p)
    return out + [L[-1]]

if __name__ == "__main__":
    force = "--force" in sys.argv; want = [a for a in sys.argv[1:] if a[0] != "-"]; last = {}; os.makedirs(os.path.join(ROOT, "land"), exist_ok=True)
    for e in json.load(open(os.path.join(ROOT, "index.json"))): last.setdefault(e["cid"], {})[round(e["len"], 1)] = e
    for cid, v in last.items():
        out = os.path.join(ROOT, "land", cid + ".json")
        if want and cid not in want or os.path.exists(out) and not force: continue
        P, g, k = [], None, 0
        for e in v.values():
            q, g2, k2 = track(header(os.path.join(ROOT, str(e["y"]), e["s"] + ".bin")))
            if g is None: g, k = g2, k2
            dx, dy = (g2["lon"] - g["lon"]) * k, (g2["lat"] - g["lat"]) * KN; P += [(x + dx, y + dy) for x, y in q]
        cx, cy = (min(p[0] for p in P) + max(p[0] for p in P)) / 2, (min(p[1] for p in P) + max(p[1] for p in P)) / 2; pts = P[::12]; near = lambda p: min(math.hypot(p[0] - a, p[1] - b) for a, b in pts)
        line = ",".join(f"{g['lat'] + y / KN:.5f},{g['lon'] + x / k:.5f}" for x, y in P[::max(1, len(P) // 60)]); print(cid, flush=True); LL = lambda q: ((q["lon"] - g["lon"]) * k, (q["lat"] - g["lat"]) * KN)
        els = ask(f'[out:json][timeout:180];(way[natural=coastline](around:3500,{line});way[natural=water](around:1100,{line});relation[natural=water](around:1100,{line});way[waterway=riverbank](around:1100,{line});way[leisure=marina](around:900,{line});node[natural=tree](around:1,{line});way[highway][highway~"^(motorway|trunk|primary|secondary)$"](around:60,{line}););out tags geom;')
        if els is None: print("   no answer"); continue
        coast, wat, mar, seen = [], [], [], set()
        for e in els:
            t = e.get("tags", {}); key = (e["type"], e["id"])
            if key in seen or e["type"] == "node": continue
            seen.add(key)
            if t.get("natural") == "coastline": coast.append([LL(q) for q in e.get("geometry", [])])
            elif t.get("natural") == "water" or t.get("waterway") == "riverbank":
                if t.get("water") in ("wastewater", "pool") or t.get("amenity") == "fountain": continue
                for r in rings(e):
                    L = [LL(q) for q in r]
                    if len(L) > 3 and abs(area(L)) > 260: wat.append(L if area(L) < 0 else L[::-1])          # clockwise: water on the right, like the coast
                for m in e.get("members", []):
                    if m.get("role") == "inner" and m.get("geometry"):
                        L = [LL(q) for q in m["geometry"]]
                        if L[0] == L[-1] and len(L) > 3 and abs(area(L)) > 200: wat.append(L if area(L) > 0 else L[::-1])       # an island
            elif t.get("leisure") == "marina" and e.get("geometry"): mar.append([LL(q) for q in e["geometry"]])
        C = [simple(c, near) for c in chain(coast)]; D = [simple(w, near) for w in wat]
        N, st = 89, 90; H = []                               # 8 km of land, a height every 90 metres
        for j in range(N):
            for i in range(N):
                h = height(g["lat"] + (cy + (j - N // 2) * st) / KN, g["lon"] + (cx + (i - N // 2) * st) / k); H.append(None if h is None else round(h * 2))
        if None in H: print("   no heights"); H = []
        on = [height(g["lat"] + y / KN, g["lon"] + x / k) for x, y in P[::max(1, len(P) // 120)]]; on = sorted(h for h in on if h is not None)
        d = dict(src="Water © OpenStreetMap contributors, ODbL. Heights: Terrain Tiles, AWS open data", lat=g["lat"], lon=g["lon"], c=[enc(c) for c in C], w=[enc(w) for w in D], m=[enc(m) for m in mar], z=dict(x=round(cx), y=round(cy), n=N, st=st, h=[H[0]] + [b - a for a, b in zip(H, H[1:])] if H else [], tr=round(sum(on) / len(on), 1) if on else 0))
        json.dump(d, open(out, "w"), separators=(",", ":")); print("  ", len(C), "coasts,", sum(map(len, C)), "points,", len(D), "waters,", len(mar), "marinas, heights", (min(H) // 2, max(H) // 2) if H else "none", os.path.getsize(out) // 1024, "KB", flush=True); time.sleep(5)
