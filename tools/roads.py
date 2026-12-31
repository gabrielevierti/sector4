#!/usr/bin/env python3
"""Real streets around each circuit, from OpenStreetMap (© OpenStreetMap contributors, ODbL): roads with their width, woods, parks, pools, car parks,
hedges and street lamps. Writes data/road/<circuit>.json once per circuit; the page paints the ground with them and puts there trees, lamps and cars.
Usage: roads.py [--force] [circuit ...]      needs only the standard library"""
import json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from buildings import ROOT, CITY, KM, KN, header, track, ask, num, area, rings
WIDTH = dict(motorway=11, trunk=10, primary=9, secondary=8, tertiary=7, unclassified=6, residential=6, living_street=5, service=4, pedestrian=5, motorway_link=6, trunk_link=6, primary_link=6, secondary_link=6, tertiary_link=6, road=6, busway=7, track=3)
CLASS = dict(motorway=0, trunk=0, primary=1, secondary=1, tertiary=2, unclassified=2, residential=3, living_street=3, service=4, pedestrian=5, busway=2, track=6)

def kind(t):                                                  # f wood, g grass and gardens, w pool, p car park, s sports ground, q square, h hedge
    if t.get("leisure") == "swimming_pool": return "w"
    if t.get("natural") == "wood" or t.get("landuse") == "forest": return "f"
    if t.get("natural") == "scrub": return "b"
    if t.get("leisure") == "pitch" or t.get("leisure") == "track": return "s"
    if t.get("amenity") == "parking": return "p" if t.get("parking", "surface") in ("surface", "yes") else None
    if t.get("leisure") in ("park", "garden", "golf_course") or t.get("landuse") in ("grass", "village_green", "recreation_ground", "meadow", "cemetery") or t.get("natural") == "grassland": return "g"
    if t.get("place") == "square" or t.get("highway") == "pedestrian": return "q"
    return None

def simple(L, tol):                                           # Douglas-Peucker
    if len(L) < 3: return L
    (x0, y0), (x1, y1) = L[0], L[-1]; m = math.hypot(x1 - x0, y1 - y0) or 1e-9; best, k = 0, 0
    for i in range(1, len(L) - 1):
        x, y = L[i]; d = abs((x - x0) * (y1 - y0) - (y - y0) * (x1 - x0)) / m if m > .01 else math.hypot(x - x0, y - y0)
        if d > best: best, k = d, i
    return [L[0], L[-1]] if best < tol else simple(L[:k + 1], tol)[:-1] + simple(L[k:], tol)

def pack(L):
    x0, y0 = round(L[0][0] * 10), round(L[0][1] * 10); q = [x0, y0]
    for p in L[1:]: x, y = round(p[0] * 10), round(p[1] * 10); q += [x - x0, y - y0]; x0, y0 = x, y
    return q

def build(els, P, g, k, lim):
    pts = P[::3]; dist = lambda x, y: min(math.hypot(x - a, y - b) for a, b in pts); to = lambda q: ((q["lon"] - g["lon"]) * k, (q["lat"] - g["lat"]) * KN); R, G, H, S, seen = [], [], [], [], set()
    for e in els:
        t = e.get("tags", {})
        if (e["type"], e["id"]) in seen: continue
        seen.add((e["type"], e["id"]))
        if e["type"] == "node": p = to(e); S.append((dist(*p), p)); continue
        hw = t.get("highway")
        if e["type"] == "way" and t.get("barrier") == "hedge" and e.get("geometry"):
            L = simple([to(q) for q in e["geometry"]], .5); d = min(dist(*p) for p in L)
            if d < 220: H.append((d, L))
            continue
        if e["type"] == "way" and hw in WIDTH and t.get("area") != "yes" and e.get("geometry"):
            if t.get("tunnel") not in (None, "no") or t.get("covered") == "yes" or num(t.get("layer")) and (t.get("layer") or "").startswith("-"): continue
            L = simple([to(q) for q in e["geometry"]], .45); n = num(t.get("lanes")); w = num(t.get("width")) or (n * 3.2 if n and hw != "service" else 0) or WIDTH[hw]; run, cur = [], []
            for p in L:                                       # only the part near the circuit
                near = dist(*p) < lim
                if near or cur: cur.append(p)
                if not near and cur: run.append(cur); cur = []
            if len(cur) > 1: run.append(cur)
            for q in run:
                if len(q) > 1: R.append((min(dist(*p) for p in q), [CLASS.get(hw.replace("_link", ""), 2), round(min(max(w, 2.6), 22) * 10), 1 if t.get("bridge") not in (None, "no") else 0, 1 if t.get("oneway") == "yes" else 0, pack(q)]))
            continue
        c = kind(t)
        if not c: continue
        for m in e.get("members", []):                        # big woods come cut at the edge of the map: the missing points are left out
            if m.get("geometry"): m["geometry"] = [q for q in m["geometry"] if q]
        if e["type"] == "relation": e["members"] = [m for m in e.get("members", []) if len(m.get("geometry") or []) > 1]
        for r in rings(e) or [m["geometry"] for m in e.get("members", []) if m.get("role") != "inner" and len(m["geometry"]) > 5 and math.dist(to(m["geometry"][0]), to(m["geometry"][-1])) < 160]:
            if len(r) < 4: continue
            L = [to(q) for q in r]; a = abs(area(L))
            if a < (12 if c == "w" else 60): continue
            L = simple(L[:-1], .4 if c == "w" else 1.2 if a < 20000 else 4)
            if len(L) < 3: continue
            d = min(dist(*p) for p in L[:: max(1, len(L) // 24)])
            if d < lim * 1.5 or c == "f": G.append((d, [c, pack(L)]))
    cut = lambda A, n: [x for _, x in sorted(A, key=lambda q: q[0])[:n]]
    return dict(src="© OpenStreetMap contributors, ODbL", lat=g["lat"], lon=g["lon"], r=cut(R, 2600), g=cut(G, 1400), h=[pack(L) for L in cut(H, 260)], l=[round(v * 10) for p in cut(S, 900) for v in p])

if __name__ == "__main__":
    force = "--force" in sys.argv; want = [a for a in sys.argv[1:] if a[0] != "-"]; last = {}; os.makedirs(os.path.join(ROOT, "road"), exist_ok=True)
    for e in json.load(open(os.path.join(ROOT, "index.json"))): last.setdefault(e["cid"], {})[round(e["len"], 1)] = e
    for cid, v in last.items():
        out = os.path.join(ROOT, "road", cid + ".json")
        if want and cid not in want or os.path.exists(out) and not force: continue
        P, g, k = [], None, 0
        for e in v.values():                                  # every layout raced here
            h = header(os.path.join(ROOT, str(e["y"]), e["s"] + ".bin")); q, g2, k2 = track(h)
            if g is None: g, k = g2, k2
            dx, dy = (g2["lon"] - g["lon"]) * k, (g2["lat"] - g["lat"]) * KN; P += [(x + dx, y + dy) for x, y in q]
        r = 420 if cid in CITY else 480; box = lambda m: f"({g['lat'] + (min(p[1] for p in P) - m) / KN:.5f},{g['lon'] + (min(p[0] for p in P) - m) / k:.5f},{g['lat'] + (max(p[1] for p in P) + m) / KN:.5f},{g['lon'] + (max(p[0] for p in P) + m) / k:.5f})"; a, b, c = box(r), box(r + 200), box(150)
        q = f'[out:json][timeout:90];(way[highway~"^({"|".join(WIDTH)})$"]{a};way[leisure~"^(swimming_pool|park|garden|pitch|golf_course)$"]{a};way[landuse~"^(grass|village_green|recreation_ground|meadow|cemetery)$"]{a};way[landuse=forest]{b};way[natural~"^(wood|scrub|grassland)$"]{b};way[amenity=parking]{a};way[place=square]{a};way[barrier=hedge]{c};node[highway=street_lamp]{c};);out geom;(relation[landuse=forest]{b};relation[natural=wood]{b};relation[leisure=park]{a};);out geom{b};'
        print(cid, flush=True); els = ask(q)
        if not els: print("   nothing for", cid); continue
        try: d = build(els, P, g, k, r)
        except Exception as x: print("   failed:", x); continue
        json.dump(d, open(out, "w"), separators=(",", ":"), ensure_ascii=False); print("  ", len(d["r"]), "roads,", len(d["g"]), "areas,", len(d["h"]), "hedges,", len(d["l"]) // 2, "lamps,", os.path.getsize(out) // 1024, "KB", flush=True); time.sleep(6)
