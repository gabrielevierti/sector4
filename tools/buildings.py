#!/usr/bin/env python3
"""Real buildings around each circuit, from OpenStreetMap (© OpenStreetMap contributors, ODbL): plan, height and kind of every building near the track,
and the single trees. Writes data/city/<circuit>.json once per circuit; the page turns the plans into buildings.
Usage: buildings.py [--force] [circuit ...]      needs only the standard library"""
import glob, gzip, json, math, os, re, sys, time, urllib.parse, urllib.request
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
HOSTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
CITY = {"monaco", "baku", "marina-bay", "las-vegas", "jeddah", "miami", "melbourne", "madring", "sirius", "montreal", "yas-marina", "mexico-city", "lusail"}
KM, KN = 111320.0, 110574.0

def header(p):
    b = open(p, "rb").read()
    if b[:2] == b"\x1f\x8b": b = gzip.decompress(b)
    return json.loads(b[4:4 + int.from_bytes(b[:4], "little")])

def track(h):
    g, T = h["geo"], h["track"]; c, s = math.cos(g["rot"]), math.sin(g["rot"]); k = KM * math.cos(math.radians(g["lat"]))
    return [(x * c - y * s, x * s + y * c) for x, y in zip(*xy(h))], g, k

def ask(q):
    for i in range(9):
        try:
            r = urllib.request.Request(HOSTS[0], urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "sector4 (github.com/gabrielevierti/sector4)"})
            d = json.load(urllib.request.urlopen(r, timeout=240))
            if d.get("elements"): return d["elements"]
            print("   empty:", d.get("remark"))
        except Exception as e: print("   retry:", str(e)[:90])
        HOSTS.append(HOSTS.pop(0)); time.sleep(6 + 4 * i)          # ask another one, and go on with the one that answers
    return None

def num(v):
    m = re.search(r"\d+(\.\d+)?", v or ""); return float(m[0]) * (.3048 if "ft" in v or "'" in v else 1) if m else 0
def area(L): return sum(L[i - 1][0] * L[i][1] - L[i][0] * L[i - 1][1] for i in range(len(L))) / 2
def inside(p, L):
    r = False
    for i in range(len(L)):
        (x0, y0), (x1, y1) = L[i - 1], L[i]
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0: r = not r
    return r
def thin(L, tol):                                            # leaves out the corners that do not change the plan
    L = L[:-1] if L[0] == L[-1] else L[:]
    while len(L) > 3:
        best, k = tol, -1
        for i in range(len(L)):
            a, b, c = L[i - 1], L[i], L[(i + 1) % len(L)]; dx, dy = c[0] - a[0], c[1] - a[1]; m = math.hypot(dx, dy)
            d = abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / m if m > .01 else 0
            if d < best: best, k = d, i
        if k < 0: break
        L.pop(k)
    return L

def rings(e):
    if e["type"] == "way": return [e["geometry"]] if e.get("geometry") else []
    out, parts = [], [m["geometry"][:] for m in e.get("members", []) if m.get("role") != "inner" and m.get("geometry")]
    while parts:
        a = parts.pop(0); go = True
        while go and a[0] != a[-1]:
            go = False
            for i, b in enumerate(parts):
                if b[0] == a[-1]: a += b[1:]
                elif b[-1] == a[-1]: a += b[::-1][1:]
                else: continue
                parts.pop(i); go = True; break
        if a[0] == a[-1]: out.append(a)
    return out

def build(cid, els, P, g, k):
    B, trees, seen = [], [], set(); pts = P[::3]
    dist = lambda x, y: min(math.hypot(x - a, y - b) for a, b in pts)
    to = lambda q: ((q["lon"] - g["lon"]) * k, (q["lat"] - g["lat"]) * KN)
    for e in els:
        t = e.get("tags", {}); 
        if e["type"] == "node": trees.append(to(e)); continue
        kind = t.get("building:part") or t.get("building") or ""
        if (e["type"], e["id"]) in seen or kind in ("", "no", "roof") and "building:part" not in t and not t.get("height"): continue
        seen.add((e["type"], e["id"])); h = num(t.get("height")) or num(t.get("building:levels")) * 3.4 + (1.5 if t.get("building:levels") else 0); lo = num(t.get("min_height")) or num(t.get("building:min_level")) * 3.4
        for r in rings(e):
            L = [to(q) for q in r]; a = area(L) if len(L) > 3 else 0
            if abs(a) < 28: continue
            L = thin(L, .55 if abs(a) < 3000 else 1.1)
            if area(L) > 0: L = L[::-1]
            c = (sum(p[0] for p in L) / len(L), sum(p[1] for p in L) / len(L)); d = min(dist(*p) for p in L[:: max(1, len(L) // 8)])
            B.append(dict(L=L, h=h, lo=lo, k=(kind if kind != "yes" else t.get("tourism") or t.get("amenity") or t.get("office") and "office" or t.get("shop") and "retail" or "yes")[:14], c=c, d=d, a=abs(a), p="building:part" in t, n=(t.get("name:en") or t.get("name") or "")[:40], col=t.get("building:colour") or "", mat=t.get("building:material") or t.get("building:facade:material") or "", rf=t.get("roof:shape") or ""))
    # where a building is described by its parts, the parts replace its outline
    prt = [b for b in B if b["p"]]; out = []
    for b in B:
        if not b["p"] and prt:
            q = [x for x in prt if abs(x["c"][0] - b["c"][0]) < 200 and abs(x["c"][1] - b["c"][1]) < 200 and inside(x["c"], b["L"])]
            if sum(x["a"] for x in q if x["lo"] < 4) > .55 * b["a"]:
                for x in q: x["n"] = x["n"] or b["n"]
                continue
        out.append(b)
    out.sort(key=lambda b: b["d"] - min(b["h"], 120) * 3); out = out[:2600]
    rows = []
    for b in out:
        x0, y0 = round(b["L"][0][0] * 10), round(b["L"][0][1] * 10); q = [x0, y0]
        for p in b["L"][1:]: x, y = round(p[0] * 10), round(p[1] * 10); q += [x - x0, y - y0]; x0, y0 = x, y
        rows.append([b["k"], round(b["h"], 1), round(b["lo"], 1), "|".join([b["n"], b["col"], b["mat"], b["rf"]]).rstrip("|"), q])
    trees = sorted(((dist(*p), p) for p in trees))[:1600]
    return dict(src="© OpenStreetMap contributors, ODbL", lat=g["lat"], lon=g["lon"], b=rows, t=[round(v * 10) for _, p in trees for v in p])

def xy(h):
    # the track in the file is moved by "off" to have its middle at zero, while lat and lon are those of the positions as they were sent
    T = h["track"]; a, b = h.get("off") or (0, 0); return [x + a for x in T["x"]], [y + b for y in T["y"]]

if __name__ == "__main__":
    force = "--force" in sys.argv; want = [a for a in sys.argv[1:] if a[0] != "-"]; last = {}; os.makedirs(os.path.join(ROOT, "city"), exist_ok=True)
    for e in json.load(open(os.path.join(ROOT, "index.json"))): last.setdefault(e["cid"], {})[round(e["len"], 1)] = e
    for cid, v in last.items():
        out = os.path.join(ROOT, "city", cid + ".json")
        if want and cid not in want or os.path.exists(out) and not force: continue
        P, g, k = [], None, 0
        for e in v.values():                                  # every layout raced here
            h = header(os.path.join(ROOT, str(e["y"]), e["s"] + ".bin")); q, g2, k2 = track(h)
            if g is None: g, k = g2, k2
            dx, dy = (g2["lon"] - g["lon"]) * k, (g2["lat"] - g["lat"]) * KN; P += [(x + dx, y + dy) for x, y in q]
        m, line = max(1, len(P) // 90), []; line = ",".join(f"{g['lat'] + y / KN:.5f},{g['lon'] + x / k:.5f}" for x, y in P[::m]); city = cid in CITY; r = 820 if cid == "monaco" else 380 if city else 520
        lat, lon = g["lat"], g["lon"]
        q = f'[out:json][timeout:180];(way[building](around:{r},{line});relation[building](around:{r},{line});way["building:part"](around:{r},{line});node[natural=tree](around:90,{line});' + (f'way[building][height](around:2200,{lat},{lon})(if:number(t["height"])>38);way[building]["building:levels"](around:2200,{lat},{lon})(if:number(t["building:levels"])>11);' if city else "") + ");out geom;"
        print(cid, flush=True); els = ask(q)
        if not els: print("   nothing for", cid); continue
        d = build(cid, els, P, g, k); json.dump(d, open(out, "w"), separators=(",", ":"), ensure_ascii=False); print("  ", len(d["b"]), "buildings,", len(d["t"]) // 2, "trees,", os.path.getsize(out) // 1024, "KB", flush=True); time.sleep(6)
