#!/usr/bin/env python3
"""
Builds the race packages of the 3D replay from public telemetry.

Sources (all public):
  - github.com/TracingInsights/<year>    telemetry, laps, flags, weather, corners, team radio (Apache-2.0)
  - github.com/f1db/f1db                 official results, grids, circuits (CC BY 4.0)
  - github.com/bacinger/f1-circuits      geographic circuit maps (MIT)
  - github.com/TUMFTM/racetrack-database real track widths (LGPL-3.0)

Usage:
  python3 tools/build_data.py --update                            # new races only: this is what the scheduled job runs
  python3 tools/build_data.py                                     # every missing race of every season
  python3 tools/build_data.py --year 2026                         # one season
  python3 tools/build_data.py --year 2026 --only "Italian Grand Prix"
  python3 tools/build_data.py --sessions --year 2026              # practice, qualifying and sprint of the races already in data/
Races already in data/ are skipped (--force rebuilds them).
"""
import argparse, glob, gzip, hashlib, json, math, os, re, shutil, subprocess, sys, urllib.error, urllib.request, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import radio
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.spatial import cKDTree

TODAY = dt.datetime.now(dt.timezone.utc).date()
YEARS = list(range(2018, TODAY.year + 1))   # new seasons are picked up by themselves
RECENT = 45                    # days during which a race is rebuilt if its data or official results change
DT = 0.2                       # time grid step (s)
FORMAT = 4

# --------------------------------------------------------------- sources
os.environ["GIT_TERMINAL_PROMPT"] = "0"

def sh(*a, cwd=None):
    return subprocess.run(a, cwd=cwd, check=True, capture_output=True, text=True).stdout

def repo(work, url, name):
    d = os.path.join(work, name)
    if not os.path.isdir(os.path.join(d, ".git")):
        sh("git", "clone", "-q", "--filter=blob:none", "--no-checkout", "--depth", "1", url, d)
    return d

def exists(url):
    """False only when GitHub says the repository is not there (a season that has not started yet)"""
    r = subprocess.run(["git", "ls-remote", "-q", url, "HEAD"], capture_output=True, text=True)
    if r.returncode == 0: return True
    if re.search(r"not found|could not read Username|Authentication failed|returned error: 40[14]", r.stderr): return False      # git asks for a login when a repository does not exist
    raise RuntimeError(r.stderr.strip())

def season_races(work, year):
    d = repo(work, f"https://github.com/TracingInsights/{year}.git", f"r{year}")
    names = sh("git", "-c", "core.quotepath=off", "ls-tree", "-r", "--name-only", "HEAD", cwd=d).split("\n")
    ev = {}
    for n in names:
        p = n.split("/")
        if len(p) == 4 and p[1] == "Race" and p[3].endswith("_tel.json"):
            ev[p[0]] = ev.get(p[0], 0) + 1
    return d, sorted(ev)

def fetch_race(d, gp):
    sh("git", "sparse-checkout", "set", "--no-cone", f"/{gp}/Race/", "!*.mp3", "!*.bin", cwd=d)
    sh("git", "checkout", "-q", cwd=d)
    return os.path.join(d, gp, "Race")

def yaml_load(p):
    import yaml
    with open(p, encoding="utf-8") as f:
        return yaml.safe_load(f)

def f1db(work):
    d = repo(work, "https://github.com/f1db/f1db.git", "f1db")
    files = ("race", "race-results", "starting-grid-positions", "qualifying-results", "fastest-laps", "leading-laps", "driver-of-the-day-results", "sprint-race-results")
    pats = [f"/src/data/seasons/{y}/races/*/{n}.yml" for y in YEARS for n in files] + [f"/src/data/seasons/{y}/*-standings.yml" for y in YEARS]
    pats += [f"/src/data/seasons/{TODAY.year + 1}/races/*/race.yml"]                         # next year's calendar, once it is out
    sh("git", "sparse-checkout", "set", "--no-cone", *pats, "/src/data/drivers/", "/src/data/circuits/", "/src/data/constructors/", "/src/data/grands-prix/", cwd=d)
    sh("git", "checkout", "-q", cwd=d)
    return os.path.join(d, "src", "data")

# --------------------------------------------------------------- helpers
def num(v):
    return None if v in (None, "None", "") else (float(v) if not isinstance(v, bool) else v)

def arr(L, k, n):
    a = L.get(k) or [None] * n
    return [num(x) for x in a]

def iso(s):
    s = s.replace("Z", "")
    if "." in s:
        a, b = s.split("."); s = a + "." + b[:6].ljust(6, "0")
    return dt.datetime.fromisoformat(s)

def isint(a):
    return np.abs(a - np.round(a)) < 1e-9

def slug(s):
    s = s.replace("São Paulo", "sao-paulo").lower().replace(" grand prix", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")

# --------------------------------------------------------------- driver
def load_driver(rdir, code):
    p = os.path.join(rdir, code, "laptimes.json")
    if not os.path.exists(p):
        return None
    L = json.load(open(p, encoding="utf-8"))
    n = len(L.get("lap", []))
    if not n:
        return None
    laps = dict(n=[int(x) for x in L["lap"]], t0=arr(L, "lST", n), t1=arr(L, "sesT", n), lt=arr(L, "time", n),
                s1=arr(L, "s1", n), s2=arr(L, "s2", n), s3=arr(L, "s3", n),
                s1T=arr(L, "s1T", n), s2T=arr(L, "s2T", n),
                life=arr(L, "life", n), stint=arr(L, "stint", n), pos=arr(L, "pos", n),
                pin=arr(L, "pin", n), pout=arr(L, "pout", n), vst=arr(L, "vst", n), vfl=arr(L, "vfl", n),
                vi1=arr(L, "vi1", n), vi2=arr(L, "vi2", n),
                acc=[bool(x) for x in L.get("iacc", [False] * n)],
                dele=[bool(x) for x in L.get("del", [False] * n)],
                fresh=[None if x in (None, "None") else bool(x) for x in L.get("fresh", [None] * n)],
                cmp=[None if x in (None, "None", "nan") else str(x) for x in L.get("compound", [None] * n)])
    for i in range(n):
        if laps["t0"][i] is None:
            laps["t0"][i] = laps["t1"][i - 1] if i and laps["t1"][i - 1] is not None else (
                laps["t1"][i] - laps["lt"][i] if laps["t1"][i] is not None and laps["lt"][i] else None)
        if laps["t1"][i] is None and laps["t0"][i] is not None and laps["lt"][i]:
            laps["t1"][i] = laps["t0"][i] + laps["lt"][i]
    P, C = [], []
    for i in range(n):
        f = os.path.join(rdir, code, f"{laps['n'][i]}_tel.json")
        if laps["t0"][i] is None or not os.path.exists(f):
            continue
        try:
            T = json.load(open(f, encoding="utf-8"))["tel"]
            k = len(T["time"])
            if k < 4:
                continue
            col = lambda c: np.array([np.nan if v in (None, "None") else float(v) for v in T[c]], float)
            t = col("time") + laps["t0"][i]
            x, y, z = col("x"), col("y"), col("z")
            v, rpm, thr = col("speed"), col("rpm"), col("throttle")
        except (KeyError, ValueError, json.JSONDecodeError):
            continue
        # original samples are integers; interpolated ones are not
        mp = isint(x) & isint(y) & isint(z) & np.isfinite(x) & np.isfinite(y)
        mc = isint(v) & isint(rpm) & np.isfinite(v)
        if mp.sum() < k * .15: mp = np.isfinite(x) & np.isfinite(y)
        if mc.sum() < k * .15: mc = np.isfinite(v)
        P.append(np.c_[t, x / 10, y / 10, z / 10][mp])
        C.append(np.c_[t, v, rpm, col("gear"), thr, col("brake"), col("drs")][mc])
    if not P:
        return None
    P, C = np.concatenate(P), np.concatenate(C)
    if len(P) < 10 or len(C) < 10: return None
    P = P[np.argsort(P[:, 0], kind="stable")]; C = C[np.argsort(C[:, 0], kind="stable")]
    P = P[np.r_[True, np.diff(P[:, 0]) > .02]]; C = C[np.r_[True, np.diff(C[:, 0]) > .02]]
    ok = ~((np.abs(P[:, 1]) < .05) & (np.abs(P[:, 2]) < .05))      # (0,0) = GPS lost
    P = P[ok]
    if len(P) < 10 or len(C) < 10:
        return None
    C = np.nan_to_num(C)
    g = np.where(np.diff(C[:, 0]) > 3)[0]                       # missing telemetry: car treated as stationary
    if len(g):
        fill = np.zeros((2 * len(g), C.shape[1])); fill[::2, 0] = C[g, 0] + .4; fill[1::2, 0] = C[g + 1, 0] - .4; fill[:, 2] = 0
        C = np.concatenate([C, fill]); C = C[np.argsort(C[:, 0], kind="stable")]
    return dict(code=code, laps=laps, P=P, C=C, gaps=[(float(C0), float(C1)) for C0, C1 in zip(fill[::2, 0], fill[1::2, 0])] if len(g) else [])

def integ(C, ts):
    v = np.interp(ts, C[:, 0], C[:, 1], left=0, right=0) / 3.6
    return np.r_[0, np.cumsum((v[1:] + v[:-1]) * .5 * np.diff(ts))]

def locate(D, T, T0, N, SEC=(None, None)):
    """
    Puts a driver in track coordinates: progress (m from the start, continuous) and lateral offset (m, + = left).
    Public GPS positions arrive at ~4 Hz with imprecise timestamps: the fine motion comes from the integral of the
    measured speed, anchored to the GPS over a window of about one second.
    """
    P, C, L = D["P"], D["C"], D["laps"]
    h, m = heading(P[:, 1:3])
    # direction is reliable only when the car moves; otherwise keep the last one
    good = m > 3
    if good.sum() < 10: return None
    last = np.maximum.accumulate(np.where(good, np.arange(len(P)), 0)); last[:np.argmax(good)] = np.argmax(good)
    si, d, _ = T.project(P[:, 1:3], h[last])
    s = si * T.step
    ts = np.arange(min(P[0, 0], C[0, 0]) - 30, max(P[-1, 0], C[-1, 0]) + 30, .1)
    I = integ(C, ts); Ip = np.interp(P[:, 0], ts, I)
    # lap anchoring: at the start of lap n progress is (n-1)*L
    at, ap = [], []
    for i, n in enumerate(L["n"]):
        if n > 1 and L["t0"][i] is not None: at.append(L["t0"][i]); ap.append((n - 1) * T.L)
        if L["t1"][i] is not None and (n > 1 or L["lt"][i]): at.append(L["t1"][i]); ap.append(n * T.L)
    if not at:
        at, ap = [P[0, 0]], [0 if s[0] < T.L / 2 else 0]
    at, ap = np.array(at), np.array(ap, float); o = np.argsort(at, kind="stable"); at, ap = at[o], np.maximum.accumulate(ap[o])
    Ia = np.interp(at, ts, I)
    # the speed channel is credible if, integrated over a lap, it gives the track length
    dA, dI = np.diff(ap), np.diff(Ia); g = (dA > T.L * .9) & (dA < T.L * 1.1)
    broken = bool(g.sum() >= 4 and np.median(np.abs(dI[g] / dA[g] - 1)) > .08)
    if broken: I = np.interp(ts, at, ap); Ip = np.interp(P[:, 0], ts, I); Ia = ap.copy()
    # progress estimated from timing + integrated speed, then nearest whole lap
    k = np.clip(np.searchsorted(at, P[:, 0]), 0, len(at) - 1)
    est_n = ap[k] - (Ia[k] - Ip); kp = np.maximum(k - 1, 0); est_p = ap[kp] + (Ip - Ia[kp])
    f = np.clip((P[:, 0] - at[kp]) / np.maximum(at[k] - at[kp], 1e-3), 0, 1); f[k == 0] = 1
    est = est_p * (1 - f) + est_n * f
    after = P[:, 0] > at[-1]; est[after] = ap[-1] + (Ip[after] - Ia[-1])
    u = s + np.round((est - s) / T.L) * T.L
    ok = (np.abs(d) < 120) & (np.abs(u - est) < T.L * .47)
    if ok.sum() < 10: return None
    tp, u, d, Ip = P[ok, 0], u[ok], d[ok], Ip[ok]
    e = u - Ip
    # drop isolated GPS jumps
    med = median_filter(e, 9, mode="nearest"); keep = np.abs(e - med) < 45
    tp, e, d = tp[keep], e[keep], d[keep]
    # where GPS is missing, timed crossings (finish line and sectors) act as anchor points
    ax, ay = list(at), list(ap)
    for i, n in enumerate(L["n"]):
        for k, q in (("s1T", SEC[0]), ("s2T", SEC[1])):
            if q is not None and L[k][i] is not None and not L["pin"][i]: ax.append(L[k][i]); ay.append((n - 1) * T.L + q)
    ax, ay = np.array(ax), np.array(ay)
    raw = np.interp(ts, tp, e); mv0 = np.interp(ts, C[:, 0], C[:, 1], left=0, right=0) > 30
    if not broken and mv0.sum() > 50 and np.std((raw - gaussian_filter1d(raw, 50, mode="nearest"))[mv0]) > 25 and len(ax) > 6:
        tp, e, d = at, ap - np.interp(at, ts, I), np.zeros(len(at)); ax, ay = at, ap      # unreliable GPS: speed + timing
    j = np.clip(np.searchsorted(tp, ax), 1, len(tp) - 1); free = np.minimum(np.abs(tp[j] - ax), np.abs(tp[j - 1] - ax)) > 4
    free &= (ax > C[0, 0]) & (ax < C[-1, 0] + 1)
    D["anch"] = int(free.sum())
    if free.any():
        tp = np.r_[tp, ax[free]]; e = np.r_[e, ay[free] - np.interp(ax[free], ts, I)]; d = np.r_[d, np.zeros(free.sum())]; o = np.argsort(tp, kind="stable"); tp, e, d = tp[o], e[o], d[o]
    grid = T0 + np.arange(N) * DT
    eg = np.interp(ts, tp, e)
    # in long gaps with the car stopped (red flag) the position stays the previous one
    vs = np.interp(ts, C[:, 0], C[:, 1], left=0, right=0)
    for g in np.where(np.diff(tp) > 6)[0]:
        x, y = np.searchsorted(ts, [tp[g], tp[g + 1] - .3])
        if y > x and vs[x:y].mean() < 5: eg[x:y] = e[g]
    mv = vs > 30
    noise = float(np.std((eg - gaussian_filter1d(eg, 50, mode="nearest"))[mv])) if mv.sum() > 50 else 2.0
    sg = float(np.clip(.45 * noise, 1.1, 4.0))                # seconds: the noisier the GPS, the more speed counts
    el = gaussian_filter1d(eg, 5 if broken else sg * 10, mode="nearest")
    # no filtering across real jumps (car moved under a red flag)
    prog = np.interp(grid + .07, ts, I + el)                # the speed channel lags the GPS by ~70 ms
    tel0, tel1 = min(P[0, 0], C[0, 0]), max(P[-1, 0], C[-1, 0])
    a, b = max(0, int(math.ceil((tel0 - T0) / DT))), min(N, int((tel1 - T0) / DT) + 1)
    dg = np.interp(grid, tp, d)
    onl = np.abs(dg) < 1.3
    dg = np.where(onl, 0, gaussian_filter1d(dg, 1.5, mode="nearest"))
    prog[:a] = prog[a]; prog[b:] = prog[b - 1]
    near = np.clip(np.searchsorted(C[:, 0], grid - .12), 0, len(C) - 1)
    far = np.zeros(N, bool)
    for x, y in D["gaps"]: far |= (grid > x + .5) & (grid < y - .5)
    far |= (grid < C[0, 0] - 1) | (grid > C[-1, 0] + 1)
    gapp = np.abs(tp[np.clip(np.searchsorted(tp, grid), 0, len(tp) - 1)] - grid) > 3
    # impossible reversing: keep progress non-decreasing except for large relocations
    c = lambda k: np.interp(grid, C[:, 0], C[:, k])
    D.update(prog=prog, d=dg, a=a, b=b, hole=far, nogps=gapp, jit=noise, v=c(1), rpm=c(2), thr=np.clip(c(4), 0, 100),
             gear=C[near, 3].copy(), brk=C[near, 5] > 0, drs=C[near, 6] > 0)
    if broken: D["v"] = np.clip(gaussian_filter1d(np.gradient(prog, DT), 2), 0, 100) * 3.6
    for q in ("v", "rpm", "thr"): D[q][far] = 0
    D["brk"][far] = False; D["drs"][far] = False
    return D

# --------------------------------------------------------------- track
def closed_resample(p, step):
    q = np.vstack([p, p[:1]])
    s = np.r_[0, np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))]
    n = max(200, int(round(s[-1] / step)))
    u = np.arange(n) * s[-1] / n
    return np.c_[[np.interp(u, s, q[:, k]) for k in range(q.shape[1])]].T, s[-1]

def gs(a, sig):
    return gaussian_filter1d(a, sig, axis=0, mode="wrap")

def tangents(c):
    t = np.roll(c[:, :2], -1, 0) - np.roll(c[:, :2], 1, 0)
    return t / np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]

class Track:
    def __init__(s, c):
        s.c = c; s.n = len(c); s.t = tangents(c)
        s.tree = cKDTree(np.c_[c[:, :2], s.t * 35])
        d = np.hypot(*(np.roll(c[:, :2], -1, 0) - c[:, :2]).T)
        s.L = d.sum(); s.step = s.L / s.n
    def project(s, p, h):
        """p: points (n,2), h: unit direction of travel -> fractional index, lateral offset (+ = left)."""
        _, i = s.tree.query(np.c_[p, h * 35])
        r = p - s.c[i, :2]; t = s.t[i]
        a = (r * t).sum(1) / s.step
        return i + np.clip(a, -1, 1), t[:, 0] * r[:, 1] - t[:, 1] * r[:, 0], i

def heading(xy):
    d = np.empty_like(xy); d[1:-1] = xy[2:] - xy[:-2]; d[0] = xy[1] - xy[0]; d[-1] = xy[-1] - xy[-2]
    m = np.hypot(d[:, 0], d[:, 1]); h = d / np.maximum(m, 1e-6)[:, None]
    return h, m

TEAMCOL = {"Red Bull Racing": "3671C6", "Ferrari": "F91536", "Mercedes": "6CD3BF", "McLaren": "F58020", "Aston Martin": "358C75", "Alpine": "2293D1", "Williams": "37BEDD",
           "AlphaTauri": "5E8FAA", "Alfa Romeo": "C92D4B", "Haas F1 Team": "B6BABD"}
TUM = {"austin": "Austin", "hungaroring": "Budapest", "catalunya": "Catalunya", "hockenheimring": "Hockenheim", "melbourne": "Melbourne", "mexico-city": "MexicoCity",
       "montreal": "Montreal", "monza": "Monza", "nurburgring": "Nuerburgring", "bahrain": "Sakhir", "interlagos": "SaoPaulo", "sepang": "Sepang", "shanghai": "Shanghai",
       "silverstone": "Silverstone", "sirius": "Sochi", "spa-francorchamps": "Spa", "spielberg": "Spielberg", "suzuka": "Suzuka", "yas-marina": "YasMarina", "zandvoort": "Zandvoort"}
WIDTH = {"monaco": 9.6, "baku": 11.5, "marina-bay": 12, "jeddah": 12, "las-vegas": 13, "miami": 13, "madring": 12.5, "imola": 11.5, "mugello": 13, "portimao": 14, "istanbul": 14, "paul-ricard": 12, "lusail": 12.5}

def rot2(q):
    return np.array([[math.cos(q), -math.sin(q)], [math.sin(q), math.cos(q)]])

def rigid(A, B, clip=6):
    """Rigidly aligns the closed line A (n,2) to B (m,2). Returns transformed A, distances, (angle, translation)."""
    n = 512; best = None
    def rs(p):
        q = np.vstack([p, p[:1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.arange(n) * s[-1] / n
        return np.c_[np.interp(u, s, q[:, 0]), np.interp(u, s, q[:, 1])]
    b = rs(B); mb = b.mean(0); zb = (b - mb) @ [1, 1j]
    for rev in (0, 1):
        a = rs(A[::-1] if rev else A); ma = a.mean(0); za = (a - ma) @ [1, 1j]
        cc = np.fft.ifft(np.fft.fft(za).conj() * np.fft.fft(zb)); j = int(np.argmax(np.abs(cc))); th = float(np.angle(cc[j]))
        e = np.sqrt((np.abs(np.roll(zb, -j) - za * np.exp(1j * th)) ** 2).mean())
        if best is None or e < best[0]: best = (e, th, mb - rot2(th) @ ma)
    _, th, off = best; tr = cKDTree(B)
    for _ in range(60):
        q = A @ rot2(th).T + off; dd, ii = tr.query(q); m = dd < max(clip, np.percentile(dd, 80))
        P, Q = A[m], B[ii[m]]; pm, qm = P.mean(0), Q.mean(0); h = (P - pm).T @ (Q - qm)
        th = math.atan2(h[0, 1] - h[1, 0], h[0, 0] + h[1, 1]); off = qm - rot2(th) @ pm
    q = A @ rot2(th).T + off
    return q, tr.query(q)[0], (th, off)

def curvature(c, sig):
    x, y = gs(c[:, 0], sig), gs(c[:, 1], sig)
    g = lambda a: (np.roll(a, -1) - np.roll(a, 1)) / 2
    dx, dy = g(x), g(y); ddx, ddy = g(dx), g(dy); st = np.hypot(dx, dy)
    return (dx * ddy - dy * ddx) / np.maximum(st, 1e-6) ** 3

def racing_line(c, lo, hi):
    """Minimum curvature line within [lo, hi] (lateral offsets from line c)."""
    from scipy.optimize import minimize
    t = tangents(c); n = np.c_[-t[:, 1], t[:, 0]]; p = c[:, :2]
    D2 = lambda q: np.roll(q, -1, 0) - 2 * q + np.roll(q, 1, 0)
    def f(a):
        r = D2(p + n * a[:, None]); w = D2(r)
        return float((r * r).sum()), 2 * (w * n).sum(1)
    r = minimize(f, np.zeros(len(c)), jac=True, method="L-BFGS-B", bounds=list(zip(lo, hi)), options=dict(maxiter=900, maxfun=1200))
    return gs(r.x, 1.5)

def build_track(drv, T0, race, work, alt=None):
    clean = []
    for D in drv:
        L = D["laps"]
        for i in range(len(L["n"])):
            if L["n"][i] < 2 or L["pin"][i] or L["pout"][i] or not L["lt"][i] or L["t0"][i] is None: continue
            a, b = np.searchsorted(D["P"][:, 0], [L["t0"][i], L["t1"][i]])
            if b - a < 120 or np.diff(D["P"][max(a - 1, 0):b + 1, 0]).max() > 2.0: continue
            clean.append((L["lt"][i], D, a, b))
    if not clean:                                               # neutralised race (Spa 2021): any complete lap will do
        for D in drv:
            L = D["laps"]
            for i in range(len(L["n"])):
                if L["t0"][i] is None or L["t1"][i] is None: continue
                a, b = np.searchsorted(D["P"][:, 0], [L["t0"][i], L["t1"][i]])
                if b - a > 120: clean.append((L["t1"][i] - L["t0"][i], D, a, b))
    clean.sort(key=lambda r: r[0])
    if not clean: return None
    best = clean[0][0]
    fast = [c for c in clean if c[0] < best * 1.12]
    if len(fast) < 20: fast = clean[:max(20, len(clean) // 2)]
    # initial shape: the valid lap that closes best among the fastest
    def shape(c):
        p = c[1]["P"][max(c[2] - 1, 0):c[3] + 1, 1:]
        return p, np.hypot(*(p[0] - p[-1])[:2])
    off = race["courseLength"] * 1000
    cand = [shape(c) for c in fast[:80]]
    ln = [np.hypot(np.diff(q[0][:, 0]), np.diff(q[0][:, 1])).sum() for q in cand]
    good = [q for q, l in zip(cand, ln) if abs(l / off - 1) < .03 and np.hypot(np.diff(q[0][:, 0]), np.diff(q[0][:, 1])).max() < 60]
    p, gapd = min(good or cand, key=lambda q: q[1])
    ref, _ = closed_resample(p, 3.0)
    # if the last stretch runs back over the start, cut it
    ref = gs(ref, 2.0); ref, _ = closed_resample(ref, 3.0)
    if alt is not None: ref = alt
    sel = fast if len(fast) <= 500 else [fast[i] for i in np.linspace(0, len(fast) - 1, 500).astype(int)]
    X, H = [], []
    for c in sel:
        q = c[1]["P"][c[2]:c[3], 1:]; h, _ = heading(q[:, :2]); X.append(q); H.append(h)
    X, H = np.concatenate(X), np.concatenate(H)
    for it in range(0 if alt is not None else 4):
        T = Track(ref); s, dd, _ = T.project(X[:, :2], H)
        ok = np.abs(dd) < (25 if it == 0 else 8)
        x = s[ok] % T.n; d = dd[ok]; z = X[ok, 2]; bi = x.astype(int)
        o = np.argsort(bi, kind="stable"); st = np.searchsorted(bi[o], np.arange(T.n + 1)); d, z = d[o], z[o]
        md, mz = np.full(T.n, np.nan), np.full(T.n, np.nan)
        for k in range(T.n):
            j = slice(st[k], st[k + 1])
            if st[k + 1] - st[k] >= 3: md[k], mz[k] = np.median(d[j]), np.median(z[j])
        fill = lambda a: a if np.isfinite(a).all() else np.interp(np.arange(len(a)), np.where(np.isfinite(a))[0], a[np.isfinite(a)], period=len(a))
        md, mz = fill(md), fill(mz)
        nrm = np.c_[-T.t[:, 1], T.t[:, 0]]
        c = ref.copy(); c[:, :2] += nrm * gs(md, 1.0)[:, None]; c[:, 2] = mz
        c, _ = closed_resample(c, 3.0); c[:, :2] = gs(c[:, :2], 1.0 if it > 1 else 1.6); c[:, 2] = gs(median_filter(c[:, 2], 9, mode="wrap"), 5)
        ref = c
    T = Track(ref)
    # finish line and sectors: median position of the cars at the timing instants
    def at(key):
        q = []
        for D in drv:
            L, P = D["laps"], D["P"]
            for i in range(len(L["n"])):
                if L["n"][i] < 2 or L["pin"][i] or L["pout"][i] or L[key][i] is None: continue
                t = L[key][i]; k = np.searchsorted(P[:, 0], t)
                if k < 2 or k >= len(P) - 1 or P[k, 0] - P[k - 1, 0] > .8: continue
                f = (t - P[k - 1, 0]) / (P[k, 0] - P[k - 1, 0]); pt = P[k - 1, 1:3] * (1 - f) + P[k, 1:3] * f
                hd = P[k, 1:3] - P[k - 1, 1:3]; m = np.hypot(*hd)
                if m > 2: q.append((*pt, *(hd / m)))
        if len(q) < 5: return None
        q = np.array(q); s, d, _ = T.project(q[:, :2], q[:, 2:]); s = s[np.abs(d) < 10]
        if len(s) < 5: return None
        ang = s / T.n * 2 * np.pi; c0 = math.atan2(np.sin(ang).mean(), np.cos(ang).mean()); r = (ang - c0 + np.pi) % (2 * np.pi) - np.pi
        return ((c0 + np.median(r)) / (2 * np.pi) * T.n) % T.n, float(np.median(np.abs(r - np.median(r))) / 2 / np.pi * T.L)
    sf, s1, s2 = at("t0"), at("s1T"), at("s2T")
    k = int(round(sf[0])) if sf else 0
    ref = np.roll(ref, -k, 0); T = Track(ref); n = T.n
    # --- real widths where available (TUM database), otherwise derived from the driven line
    base = WIDTH.get(race["circuitId"], 12.5)
    ratio = T.L / (race["courseLength"] * 1000)
    kv = curvature(ref, 3)
    amp = np.clip((1 - ratio - .001) / .008, 0, 1)
    swing = gs(np.clip((gs(curvature(ref, 4), 3) - gs(curvature(ref, 4), 26)) * 75, -1, 1), 4)
    off = -swing * amp * (base / 2 - 1.7)                      # track centre relative to the GPS line
    wl, wr = off + base / 2, base / 2 - off
    src = np.zeros(n); fit = None
    f = os.path.join(work, "tum", "tracks", TUM.get(race["circuitId"], "-") + ".csv")
    if os.path.exists(f):
        tum = np.loadtxt(f, delimiter=","); q, dist, (th, _) = rigid(tum[:, :2], ref[:, :2]); fit = float(np.median(dist))
        if fit < 6:
            tt = tangents(q); 
            if np.sum(tt * T.t[cKDTree(ref[:, :2]).query(q)[1]]) < 0: q = q[::-1]; tum = tum[::-1][:, [0, 1, 3, 2]]; tt = tangents(q)
            s, d, i = T.project(q, tt)
            good = np.abs(d) < np.maximum(tum[:, 2] + tum[:, 3], 9) / 2 + 1.0
            L_, R_ = np.zeros(n), np.zeros(n); cnt = np.zeros(n)
            np.add.at(L_, i[good], (d + tum[:, 3])[good]); np.add.at(R_, i[good], (tum[:, 2] - d)[good]); np.add.at(cnt, i[good], 1)
            have = cnt > 0; near = gs(have.astype(float), 1.5) > .12
            if have.sum() > n * .3:
                ix = np.where(have)[0]; ii = np.arange(n)
                L_ = np.interp(ii, ix, (L_ / np.maximum(cnt, 1))[have], period=n); R_ = np.interp(ii, ix, (R_ / np.maximum(cnt, 1))[have], period=n)
                bl = gs(near.astype(float), 6); bl = np.clip(bl * 1.6 - .6, 0, 1)
                wl = wl * (1 - bl) + L_ * bl; wr = wr * (1 - bl) + R_ * bl; src = bl
    wl, wr = gs(np.maximum(wl, 1.35), 2.5), gs(np.maximum(wr, 1.35), 2.5)
    # if the GPS line is a centre line (older seasons) compute a plausible racing line
    cen = (wl - wr) / 2
    rl = np.zeros(n)
    if np.std(cen) < .95:
        rl = racing_line(ref, -(wr - 1.25), wl - 1.25)
    out = dict(c=ref, wl=wl, wr=wr, rl=rl, L=T.L, T=T, sfstd=sf[1] if sf else None, nfast=len(sel), real=float((src > .5).mean()), fit=fit, cen=float(np.std(cen)), ratio=ratio)
    out["sec"] = [None if q is None else round(((q[0] - k) % n) * T.step, 1) for q in (s1, s2)]
    return out

def pit_lane(drv, T, T0):
    ti = lambda t: int(round((t - T0) / DT))
    runs, stops, keep = [], {}, []
    for D in drv:
        L, P = D["laps"], D["P"]
        for i in range(len(L["n"])):
            pin = L["pin"][i]
            if pin is None: continue
            po = L["pout"][i + 1] if i + 1 < len(L["n"]) else None
            if po is None or not (12 < po - pin < 75): continue
            a, b = np.searchsorted(P[:, 0], [pin - 8, po + 10])
            if a < 1 or b >= len(P) or b - a < 20 or np.diff(P[a:b, 0]).max() > 2.5: continue
            runs.append((po - pin, P[a:b, 1:]))
            x, y = ti(pin), ti(po); q = np.where(D["v"][x:y] < 3)[0]
            if len(q) > 3: stops.setdefault(D["code"], []).append(x + int(np.median(q)))
            keep.append((D, x, y))
    if not runs: return None
    runs.sort(key=lambda r: r[0]); runs = runs[:max(3, len(runs) * 2 // 3)]
    def res(p, n=240):
        s = np.r_[0, np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1])))]; u = np.linspace(0, s[-1], n)
        return np.c_[[np.interp(u, s, p[:, k]) for k in range(3)]].T, s[-1]
    ln = np.array([res(r[1])[1] for r in runs]); B, Lp = res(runs[int(np.argmin(np.abs(ln - np.median(ln))))][1])
    acc = [[] for _ in B]; tr = cKDTree(B[:, :2])
    for _, p in runs[:50]:
        q, _ = res(p, 400); dd, ii = tr.query(q[:, :2])
        for d, i, pt in zip(dd, ii, q):
            if d < 7: acc[i].append(pt)
    M = np.array([np.median(a, 0) if len(a) > 2 else b for a, b in zip(acc, B)]); M = gaussian_filter1d(M, 2.0, axis=0, mode="nearest")
    # progress (within the lap) of pit entry and exit, and of each driver's box
    md = lambda v: float(np.median(np.mod(v, T.L))) if len(v) else None
    ent = [D["prog"][x] for D, x, y in keep if D["a"] <= x < D["b"]]; ex = [D["prog"][y] for D, x, y in keep if D["a"] <= y < D["b"]]
    def circ_med(v):
        a = np.array(v) % T.L / T.L * 2 * np.pi; c0 = math.atan2(np.sin(a).mean(), np.cos(a).mean()); r = (a - c0 + np.pi) % (2 * np.pi) - np.pi
        return round(float(((c0 + np.median(r)) / 2 / np.pi * T.L) % T.L), 1)
    by = {D["code"]: D for D in drv}
    st = {c: circ_med([by[c]["prog"][k] for k in ks]) for c, ks in stops.items()}
    return dict(p=M, stops=st, len=float(Lp), n=len(runs), ent=circ_med(ent), ex=circ_med(ex))

# --------------------------------------------------------------- geographic orientation
def georef(geo, T, clat, clon, length):
    best = None
    for f in geo["features"]:
        co = np.array([q[:2] for q in f["geometry"]["coordinates"]], float)
        lat0, lon0 = co[:, 1].mean(), co[:, 0].mean()
        if math.hypot((lat0 - clat) * 111, (lon0 - clon) * 111 * math.cos(math.radians(clat))) > 14: continue
        k = 111320.0
        G = np.c_[(co[:, 0] - lon0) * k * math.cos(math.radians(lat0)), (co[:, 1] - lat0) * 110574.0]
        g, Lg = closed_resample(np.c_[G, np.zeros(len(G))], 12)
        c, _ = closed_resample(T.c, 12)
        g, c = g[:, :2], c[:, :2]
        n = 256
        def rs(p):
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(np.vstack([p, p[:1]]), axis=0).T))]
            u = np.arange(n) * s[-1] / n; q = np.vstack([p, p[:1]])
            return np.c_[np.interp(u, s, q[:, 0]), np.interp(u, s, q[:, 1])]
        A = rs(c); A0 = A - A.mean(0)
        za = A0[:, 0] + 1j * A0[:, 1]
        for rev in (False, True):
            B = rs(g[::-1] if rev else g); B0 = B - B.mean(0); zb = B0[:, 0] + 1j * B0[:, 1]
            cc = np.fft.ifft(np.fft.fft(za).conj() * np.fft.fft(zb))     # cyclic correlation
            j = int(np.argmax(np.abs(cc)))
            r = cc[j]; th = np.angle(r); sc = np.abs(r) * 1.0 / (np.abs(za) ** 2).sum() * 1.0
            e = np.sqrt((np.abs(np.roll(zb, -j) - za * np.exp(1j * th)) ** 2).mean())
            if best is None or e < best[0]:
                best = [e, th, A.mean(0), B.mean(0), lat0, lon0, f["properties"].get("altitude"), Lg, sc]
        if best:
            # rigid ICP on the nearest points
            th, ma, mb = best[1], best[2], best[3]
            R = lambda q: np.array([[math.cos(q), -math.sin(q)], [math.sin(q), math.cos(q)]])
            gd, _ = closed_resample(np.c_[g, np.zeros(len(g))], 3); tr = cKDTree(gd[:, :2])
            off = mb - R(th) @ ma
            for _ in range(40):
                q = c @ R(th).T + off; dd, ii = tr.query(q)
                m = dd < max(15, np.percentile(dd, 85))
                P, Q = c[m], gd[ii[m], :2]; pm, qm = P.mean(0), Q.mean(0)
                h = (P - pm).T @ (Q - qm); th = math.atan2(h[0, 1] - h[1, 0], h[0, 0] + h[1, 1]); off = qm - R(th) @ pm
            best[0] = float(np.median(dd)); best[1] = th; best.append(off)
    if best is None or best[0] > 60:                            # no map for this layout: F1 coordinates already point north
        return dict(rot=0.0, lat=round(clat, 6), lon=round(clon, 6), alt=None, err=None)
    # th: rotation from F1 coordinates to (east, north)
    lat0, lon0, off = best[4], best[5], best[-1]
    return dict(rot=round(float(best[1]), 5), lat=round(lat0 + float(off[1]) / 110574.0, 6),
                lon=round(lon0 + float(off[0]) / (111320.0 * math.cos(math.radians(lat0))), 6),
                alt=best[6], err=round(best[0], 1))

# --------------------------------------------------------------- packing
def planes(a, n=2):
    a = a.astype(np.int64); q = (a << 1) ^ (a >> 63)
    return b"".join(((q >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(n))

def d1(a, n=2):  # first difference
    return planes(np.diff(a, prepend=0), n)

def pack(S, lat, v, rpm, thr, flags):
    """
    One driver's columns, all integers: speed (km/h, second difference), progress (0.1 m), lateral offset (0.1 m),
    rpm (/50), throttle (%), status byte. Progress is predicted from speed: only the GPS correction is stored.
    """
    v = v.astype(np.int64); W = 13 * v + 7 * np.r_[v[1:], v[-1:]]
    C = np.cumsum(np.r_[0, W[1:] + W[:-1]]); q = S - S[0] - C // 72
    return planes(np.diff(np.diff(v, prepend=0), prepend=0)) + d1(q, 3) + d1(lat) + d1(rpm) + d1(thr, 1) + flags.astype(np.uint8).tobytes()

def r1(a, n=1):
    return [None if v is None or (isinstance(v, float) and not math.isfinite(v)) else (round(v, n) if n else int(round(v))) for v in a]

def other_ref(root, race, year):
    best = None
    for p in glob.glob(os.path.join(root, "20*", "*.*")):
        try:
            raw = gzip.decompress(open(p, "rb").read()); h = json.loads(raw[4:4 + int.from_bytes(raw[:4], "little")])
        except Exception: continue
        if h["circuitId"] != race["circuitId"] or "off" not in h or abs(h["len"] / race["courseLength"] - 1) > .01 or h["track"]["L"] / h["len"] / 1000 < .972: continue
        k = abs(h["year"] - year)
        if k == 0: continue
        if best is None or k < best[0]: best = (k, np.c_[np.array(h["track"]["x"]) + h["off"][0], np.array(h["track"]["y"]) + h["off"][1], np.array(h["track"]["z"]) + h["zmin"]])
    return None if best is None else best[1]

def trim_retired(D, r):
    """Retired cars sometimes carry ghost laps and samples for the rest of the race: keep the official laps plus the retirement one."""
    if not r or not r.get("reasonRetired") or r.get("laps") is None: return
    L, nl = D["laps"], int(r["laps"])
    keep = [i for i, n in enumerate(L["n"]) if n <= nl + 1]
    if keep and len(keep) < len(L["n"]):
        for k in L: L[k] = [L[k][i] for i in keep]
    t0 = next((L["t1"][i] for i, n in enumerate(L["n"]) if n == nl and L["t1"][i] is not None), L["t0"][0])
    if t0 is None: return
    C, P = D["C"], D["P"]; m = (C[:, 0] < t0 + 300) & (C[:, 1] > 5)
    if m.any():
        # the retirement lap ends when the car stops and does not move again within two minutes
        t = C[m, 0]; g = np.where((np.diff(t) > 120) & (t[:-1] > t0))[0]; end = (t[g[0]] if len(g) else t[-1]) + 20
        if (C[:, 0] <= end).sum() > 20 and (P[:, 0] <= end).sum() > 20:
            D["C"], D["P"] = C[C[:, 0] <= end], P[P[:, 0] <= end]
            for i, n in enumerate(L["n"]):
                if n == nl + 1 and L["t1"][i] is not None and L["t1"][i] > end: L["t1"][i] = None

# --------------------------------------------------------------- practice, qualifying, sprint
SESSIONS = {"Practice 1": "fp1", "Practice 2": "fp2", "Practice 3": "fp3", "Qualifying": "q", "Sprint Qualifying": "sq", "Sprint Shootout": "sq", "Sprint": "s"}

class Base:
    """What a session takes from the race of the same weekend: the circuit, already rebuilt from hundreds of laps."""
    def __init__(s, p):
        raw = gzip.decompress(open(p, "rb").read()); s.h = h = json.loads(raw[4:4 + int.from_bytes(raw[:4], "little")]); t = h["track"]
        s.T = Track(np.c_[np.array(t["x"]) + h["off"][0], np.array(t["y"]) + h["off"][1], np.array(t["z"]) + h["zmin"]])

NOMINAL = {"q": (1080, 900, 720), "sq": (720, 600, 480)}   # length of Q1, Q2 and Q3, seconds

def parts(sinfo, kind, T0, end):
    """Q1, Q2, Q3: [from, to, name]. A red flag inside a part does not end it, unless less than two minutes were left: then it is not run again"""
    q = sinfo.get("session_status") or {}; on, run = None, []
    for t, x in zip(q.get("Time", []), q.get("Status", [])):
        if x == "Started" and on is None: on = t
        elif x in ("Finished", "Aborted") and on is not None: run.append([on - T0, t - T0]); on = None
    if on is not None: run.append([on - T0, end - T0])
    if not run: return []
    if kind not in NOMINAL: return [[round(run[0][0], 1), round(run[-1][1], 1), ""]]
    seg, done, N = [], 1e9, NOMINAL[kind]
    for a, b in run:
        if done >= N[min(len(seg), 3) - 1] - 120 and len(seg) < 3: seg.append([a, b]); done = 0
        else: seg[-1][1] = b
        done += b - a
    return [[round(a, 1), round(b, 1), f"Q{i + 1}"] for i, (a, b) in enumerate(seg)]

def classify(drivers, kind, seg):
    """Order of a timed session, from the laps in the package. Qualifying: who reached the last part first, then by the time set in the last part each one took"""
    R = []; seg = seg or [[0, 1e9, ""]]; part = lambda t: next((j for j, g in enumerate(seg) if t < g[1]), len(seg) - 1)
    for d in drivers:
        L = d["laps"]; best = {}; last = max([part(t) for t in L["pout"] if t is not None] or [0])
        for i, lt in enumerate(L["lt"]):
            if lt is None or L["de"][i] or L["pin"][i] is not None or L["pout"][i] is not None or L["t0"][i] is None or L["t1"][i] is None: continue
            k = part(L["t0"][i])
            if lt < best.get(k, 1e9): best[k] = lt
        last = max([last, *best]) if best else -1
        R.append((-last, best.get(last, 1e8), min(best.values(), default=1e9), d["c"], d, best))
    R.sort(key=lambda r: r[:4])
    for i, r in enumerate(R): d, b = r[4], r[5]; d["pos"] = i + 1 if b else None; d["ptxt"] = str(i + 1) if b else "NC"; d["q"] = [round(b[k], 3) if k in b else None for k in range(len(seg) if kind in NOMINAL else 1)]; d["rch"] = max(0, -r[0])

def build(rdir, year, gp, race, res, work, drvinfo, geo, circ, out, kind=None, base=None):
    """One package. kind: None for the Grand Prix, otherwise a key of SESSIONS; base: the package of the race"""
    timed = kind not in (None, "s"); ty = "p" if timed and kind[0] == "f" else kind
    info = json.load(open(os.path.join(rdir, "drivers.json"), encoding="utf-8"))["drivers"]
    sinfo = json.load(open(os.path.join(rdir, "session_info.json"), encoding="utf-8")) if os.path.exists(os.path.join(rdir, "session_info.json")) else {}
    drv = []
    for d in info:
        D = load_driver(rdir, d["driver"])
        if D:
            q = json.load(open(os.path.join(rdir, d["driver"], "laptimes.json"), encoding="utf-8"))
            d.setdefault("dn", next((x for x in q.get("dNum", []) if x not in (None, "None")), "0"))
            d.setdefault("team", next((x for x in q.get("team", []) if x not in (None, "None")), "?"))
            d["tc"] = d.get("tc") or TEAMCOL.get(d["team"], "888888")
            D["info"] = d
            if not timed: trim_retired(D, next((r for r in res if str(r.get("driverNumber")) == str(d["dn"]).split(".")[0]), None))
            drv.append(D)
    if len(drv) < 5: raise RuntimeError("telemetria insufficiente")
    lights = min(D["laps"]["t0"][0] for D in drv if D["laps"]["n"][0] == 1 and D["laps"]["t0"][0] is not None)
    ss = sinfo.get("session_status") or {}; seg = None
    if timed: lights = next((t for t, x in zip(ss.get("Time", []), ss.get("Status", [])) if x == "Started"), lights)
    T0 = lights - 6.0
    end = max(max(D["P"][-1, 0], D["C"][-1, 0]) for D in drv)
    if timed:                                                   # until the last car is back, three minutes after the flag at the latest
        off = [t for t, x in zip(ss.get("Time", []), ss.get("Status", [])) if x in ("Finished", "Aborted")]
        if off: end = min(end, off[-1] + 210)
        for D in drv: D["P"], D["C"] = D["P"][D["P"][:, 0] <= end], D["C"][D["C"][:, 0] <= end]
        drv = [D for D in drv if len(D["P"]) > 20 and len(D["C"]) > 20]; seg = parts(sinfo, ty, T0, end)
    N = int((end - T0) / DT) + 2
    if base: t = base.h["track"]; tk = dict(T=base.T, L=t["L"], sec=t["sec"], ratio=1)
    else: tk = build_track(drv, T0, race, work)
    if tk is None: raise RuntimeError("the track could not be rebuilt")
    if tk["ratio"] < .972:                                      # patchy GPS: use the line of the same circuit from another season
        alt = other_ref(os.path.dirname(os.path.dirname(out)), race, year)
        if alt is not None: tk = build_track(drv, T0, race, work, alt)
    T = tk["T"]
    drv = [D for D in drv if locate(D, T, T0, N, tk["sec"])]
    if len(drv) < 5 and base: raise RuntimeError("not enough telemetry")
    pit = None if base else pit_lane(drv, T, T0)
    # DRS zones from the actual openings
    zones = []
    hist = np.zeros(T.n)
    for D in [] if base else drv:
        m = D["drs"] & (D["v"] > 100); m[:D["a"]] = False; m[D["b"]:] = False
        if m.sum() < 3: continue
        i = (D["prog"][m] / T.step).astype(int) % T.n
        np.add.at(hist, i[D["d"][m] == 0], 1)
    if hist.sum() > 150:
        hs = gs(hist, 3); on = hs > max(3, np.percentile(hs[hs > .5], 60) * .22)
        k0 = int(np.argmin(on)); r = np.roll(on, -k0)
        e = np.where(np.diff(np.r_[0, r.astype(int), 0]))[0].reshape(-1, 2)
        zones = [[round(((x + k0) % T.n) * T.step), round(((y + k0) % T.n) * T.step)] for x, y in e if (y - x) * T.step > 150]
    # corners
    cj = {} if base else json.load(open(os.path.join(rdir, "corners.json"), encoding="utf-8"))
    corners = []
    for i, nn in enumerate(cj.get("CornerNumber", [])):
        p = np.array([cj["X"][i] / 10, cj["Y"][i] / 10]); d = np.hypot(*(T.c[:, :2] - p).T); k = int(np.argmin(d))
        if d[k] < 90:
            let = (cj.get("CornerLetter") or [""] * 99)[i] or ""
            corners.append([f"{int(nn)}{let}", round(k * T.step, 1)])
    corners.sort(key=lambda c: c[1])
    est_corners = False
    if len(corners) < 6 and not base:                                          # no valid map for this circuit: corners from curvature
        est_corners = True; kk = curvature(T.c, 4); a = np.abs(kk); corners = []; on = a > 1 / 260
        k0 = int(np.argmin(a)); r = np.roll(on, -k0); e = np.where(np.diff(np.r_[0, r.astype(int), 0]))[0].reshape(-1, 2)
        for x, y in e:
            if (y - x) * T.step < 18: continue
            idx = (np.arange(x, y) + k0) % T.n; sg = np.sign(kk[idx])
            for part in np.split(idx, np.where(np.diff(sg))[0] + 1):
                if len(part) * T.step >= 18: corners.append(float(part[int(np.argmax(a[part]))] * T.step))
        corners = [[str(i + 1), round(c, 1)] for i, c in enumerate(sorted(corners))]
    sectors = []
    for i, nn in enumerate(cj.get("MarshalSectorNumber", []) or []):
        p = np.array([cj["MarshalSectorX"][i] / 10, cj["MarshalSectorY"][i] / 10]); d = np.hypot(*(T.c[:, :2] - p).T); k = int(np.argmin(d))
        if d[k] < 120: sectors.append([int(nn), round(k * T.step, 1)])
    g = base.h["geo"] if base else georef(geo, T, circ["latitude"], circ["longitude"], race["courseLength"]) if circ else None
    # weather
    W = json.load(open(os.path.join(rdir, "weather.json"), encoding="utf-8")) if os.path.exists(os.path.join(rdir, "weather.json")) else {}
    wx = [[round(t - T0, 1), r1([num(W["wAT"][i])])[0], r1([num(W["wTT"][i])])[0], r1([num(W["wH"][i])], 0)[0], r1([num(W["wP"][i])])[0],
           r1([num(W["wWS"][i])])[0], r1([num(W["wWD"][i])], 0)[0], 1 if W["wR"][i] in (True, "True", "true") else 0]
          for i, t in enumerate(W.get("wT", [])) if t is not None and t > T0 - 300 and t < end + 200]
    # flags
    ts = sinfo.get("track_status") or {}
    status = [[round(t - T0, 1), str(s)] for t, s in zip(ts.get("Time", []), ts.get("Status", []))]
    pre = [s for s in status if s[0] <= 0]; status = ([[0, pre[-1][1]]] if pre else [[0, "1"]]) + [s for s in status if 0 < s[0] < N * DT]
    t0d = iso(sinfo["t0_date"]) if sinfo.get("t0_date") else None
    msgs = []
    if os.path.exists(os.path.join(rdir, "rcm.json")):
        R = json.load(open(os.path.join(rdir, "rcm.json"), encoding="utf-8"))
        for i, t in enumerate(R.get("time", [])):
            if t in (None, "None"): continue
            try: s = float(t)
            except (ValueError, TypeError):
                if t0d is None: continue
                s = (iso(t) - t0d).total_seconds()
            s -= T0
            if -900 < s < N * DT + 600:
                dn = R["dNum"][i]; sc = R["sector"][i]
                msgs.append([round(s, 1), R["cat"][i], R["msg"][i], None if R["flag"][i] == "None" else R["flag"][i],
                             None if sc in (None, "None") else int(float(sc)), None if dn in (None, "None") else str(dn).split(".")[0]])
    # overtakes (only where published)
    ot = None
    if os.path.exists(os.path.join(rdir, "overtakes.json")):
        O = json.load(open(os.path.join(rdir, "overtakes.json"), encoding="utf-8")); ev = O.get("events") or {}
        ot = {"keys": list(ev.keys()), "drivers": O.get("drivers"), "ev": ev, "tot": {k: v for k, v in O.items() if k not in ("events", "drivers", "loops")}}
    # header + columns
    byn = {str(r.get("driverNumber")): r for r in res}
    if timed:
        ids = {d["num"]: d["id"] for d in base.h["drivers"]}
        byn = {str(D["info"]["dn"]).split(".")[0]: dict(driverId=ids.get(str(D["info"]["dn"]).split(".")[0])) for D in drv}
    prov = not timed and not any(isinstance(r.get("position"), int) for r in res)
    if prov:                                                      # official results not published yet: finishing order on track, replaced later
        o = sorted((D for D in drv if D["laps"]["n"]), key=lambda D: (-len(D["laps"]["n"]), D["laps"]["t1"][-1] or 1e9)); top = len(o[0]["laps"]["n"]) if o else 0
        byn = {str(D["info"]["dn"]).split(".")[0]: dict(byn.get(str(D["info"]["dn"]).split(".")[0], {}), position=i + 1 if len(D["laps"]["n"]) >= .9 * top else None, positionText=str(i + 1) if len(D["laps"]["n"]) >= .9 * top else "DNF", laps=len(D["laps"]["n"])) for i, D in enumerate(o)}
    blob, ds = [], []
    off = np.round((T.c[:, :2].max(0) + T.c[:, :2].min(0)) / 2, 0)
    zmin = float(T.c[:, 2].min())
    if base: off = np.array(base.h["off"]); zmin = float(base.h["zmin"])
    for D in drv:
        a, b = D["a"], D["b"]; L = D["laps"]
        pr = np.round(D["prog"][a:b] * 10).astype(np.int64); s0 = int(pr[0]); lat = np.round(D["d"][a:b] * 10).astype(int)
        pitm = np.zeros(N, bool)
        for i in range(len(L["n"])):
            if L["pin"][i] is not None:
                po = L["pout"][i + 1] if i + 1 < len(L["n"]) and L["pout"][i + 1] is not None else (L["t1"][i] or L["pin"][i]) + 0
                p0, p1 = int((L["pin"][i] - T0) / DT), int((po - T0) / DT)
                pitm[max(p0, 0):max(p1, 0)] = True
            elif L["pout"][i] is not None and (i == 0):
                pitm[:max(0, int((L["pout"][i] - T0) / DT))] = True
            elif timed and L["pout"][i] is not None and L["pin"][i - 1] is None and L["t0"][i] is not None:
                pitm[max(0, int((L["t0"][i] - T0) / DT)):max(0, int((L["pout"][i] - T0) / DT))] = True
        fl = np.clip(D["gear"], 0, 9).astype(int) | (D["brk"].astype(int) << 4) | (D["drs"].astype(int) << 5) | (pitm.astype(int) << 6) | (D["hole"].astype(int) << 7)
        cols = pack(pr, lat, np.round(D["v"][a:b]), np.round(D["rpm"][a:b] / 50), np.round(D["thr"][a:b]), fl[a:b])
        blob.append(cols)
        n = D["info"]; r = byn.get(str(n["dn"]).split(".")[0], {})
        if not n.get("ln"):                                     # name missing in the source: taken from the official results
            p = os.path.join(work, "f1db", "src", "data", "drivers", f"{r.get('driverId')}.yml")
            y = yaml_load(p) if r.get("driverId") and os.path.exists(p) else {}
            n["fn"], n["ln"] = y.get("firstName") or "", y.get("lastName") or D["code"]
        did = drvinfo.get(r.get("driverId"), {})
        rel = lambda k, p=2: r1([None if v is None else v - T0 for v in L[k]], p)
        ds.append(dict(c=D["code"], num=str(n["dn"]).split(".")[0], fn=n["fn"], ln=n["ln"], team=n["team"], col=(n.get("tc") or "888888").lower(),
                       id=r.get("driverId"), a=a, n=b - a, s0=s0,
                       pos=r.get("position"), ptxt=r.get("positionText") or r.get("position"), grid=r.get("gridPosition"), gtxt=r.get("gridPositionText"),
                       pts=r.get("points"), time=r.get("time"), gap=r.get("gap"), out=r.get("reasonRetired"), pen=r.get("timePenalty"), nl=r.get("laps"),
                       laps=dict(n=L["n"], t0=rel("t0"), t1=rel("t1"), lt=r1(L["lt"], 3), s1=r1(L["s1"], 3), s2=r1(L["s2"], 3), s3=r1(L["s3"], 3),
                                 pos=r1(L["pos"], 0), cmp=[{"SOFT": "S", "MEDIUM": "M", "HARD": "H", "INTERMEDIATE": "I", "WET": "W", "HYPERSOFT": "HS", "ULTRASOFT": "US", "SUPERSOFT": "SS", "SUPERHARD": "SH"}.get(c, None) for c in L["cmp"]],
                                 life=r1(L["life"], 0), st=r1(L["stint"], 0), fr=[None if f is None else int(f) for f in L["fresh"]],
                                 pin=rel("pin"), pout=rel("pout"), vst=r1(L["vst"], 0), vfl=r1(L["vfl"], 0), v1=r1(L["vi1"], 0), v2=r1(L["vi2"], 0),
                                 ok=[int(x) for x in L["acc"]], de=[int(x) for x in L["dele"]])))
    if timed: classify(ds, ty, seg)
    c = T.c.copy(); c[:, :2] -= off; c[:, 2] -= zmin
    track = base.h["track"] if base else dict(L=round(tk["L"], 1), n=T.n, x=r1(c[:, 0].tolist(), 2), y=r1(c[:, 1].tolist(), 2), z=r1(c[:, 2].tolist(), 2),
                 wl=r1(tk["wl"].tolist(), 2), wr=r1(tk["wr"].tolist(), 2), rl=r1(tk["rl"].tolist(), 2), real=round(tk["real"], 2),
                 sec=tk["sec"], corners=corners, cest=int(est_corners), msec=sectors, drs=zones, rot=cj.get("Rotation"), street=race.get("circuitType") == "STREET")
    if pit:
        q = pit["p"].copy(); q[:, :2] -= off; q[:, 2] -= zmin
        track["pit"] = dict(x=r1(q[:, 0].tolist(), 2), y=r1(q[:, 1].tolist(), 2), z=r1(q[:, 2].tolist(), 2),
                            stops=pit["stops"], ent=pit["ent"], ex=pit["ex"])
    si = sinfo.get("session_info") or {}
    head = dict(v=FORMAT, year=year, gp=gp, slug=slug(gp), round=race["round"], date=str(race["date"]), official=race.get("officialName"),
                circuit=circ.get("name") if circ else None, circuitId=race["circuitId"], full=circ.get("fullName") if circ else None, country=circ.get("countryId") if circ else None,
                place=circ.get("placeName") if circ else None, len=race["courseLength"], laps=race["laps"] if not kind else max(len(D["laps"]["n"]) for D in drv),
                dt=DT, N=N, t0=6.0, dur=round(N * DT, 1), utc=(t0d + dt.timedelta(seconds=T0)).isoformat() if t0d else None,
                gmt=si.get("GmtOffset"), geo=g, zmin=round(zmin, 1), off=[float(off[0]), float(off[1])], track=track, wx=wx, status=status, msg=msgs, ot=ot, drivers=ds, **(dict(prov=1) if prov else {}), **(dict(kind=kind, ses=os.path.basename(rdir), day=(sinfo.get("session_info") or {}).get("StartDate", "")[:10] or None, seg=seg) if kind else {}))
    hb = json.dumps(head, ensure_ascii=False, separators=(",", ":")).encode()
    raw = len(hb).to_bytes(4, "little") + hb + b"".join(blob)
    gz = gzip.compress(raw, 9, mtime=0)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "wb").write(gz)
    if kind: return head, dict(kb=len(gz) // 1024, nd=len(ds), dur=round(N * DT))
    diag = dict(kb=len(gz) // 1024, head=len(hb) // 1024, L=round(tk["L"]), off=race["courseLength"] * 1000, geo=g["err"] if g else -1, pit=pit and pit["n"],
                drs=len(zones), corners=len(corners), jit=round(float(np.mean([D["jit"] for D in drv])), 2), z=round(float(c[:, 2].max()), 1),
                w=[round(float(x), 1) for x in np.percentile(tk["wl"] + tk["wr"], [5, 50, 95])], sf=tk["sfstd"] and round(tk["sfstd"], 1), real=round(tk["real"], 2), fit=tk["fit"] and round(tk["fit"], 1), cen=round(tk["cen"], 2), ratio=round(tk["ratio"], 4), chk=check(drv, T, T0), anch=int(sum(D["anch"] for D in drv)), nd=len(ds), dur=round(N * DT))
    return head, diag

def index_entry(h, kb):
    T = h["track"]; k = max(1, T["n"] // 150)
    top = sorted([d for d in h["drivers"] if isinstance(d["pos"], int)], key=lambda d: d["pos"])[:3]
    wet = sum(w[7] for w in h["wx"] if 0 < w[0] < h["dur"]) >= 2
    fl = min(((l, d["c"]) for d in h["drivers"] for l in d["laps"]["lt"] if l), default=(None, None))
    # track drawing in geographic orientation (north up)
    rot = h["geo"]["rot"] if h["geo"] else 0
    x, y = np.array(T["x"][::k]), np.array(T["y"][::k])
    X, Y = x * math.cos(rot) - y * math.sin(rot), x * math.sin(rot) + y * math.cos(rot)
    X -= (X.max() + X.min()) / 2; Y -= (Y.max() + Y.min()) / 2
    s = 100 / max(np.ptp(X), np.ptp(Y))
    return dict(y=h["year"], r=h["round"], **(dict(prov=1) if h.get("prov") else {}), s=h["slug"], gp=h["gp"], d=h["date"], c=h["circuit"], cid=h["circuitId"], co=h["country"], pl=h["place"], len=h["len"], laps=h["laps"],
                win=[dict(c=d["c"], ln=d["ln"], fn=d["fn"], team=d["team"], col=d["col"]) for d in top], wet=int(wet),
                sc=sum(1 for q in h["status"] if q[1] == "4"), rf=sum(1 for q in h["status"] if q[1] == "5"),
                fl=[fl[0], fl[1]], z=round(max(T["z"]), 0), kb=kb,
                p=" ".join(f"{a:.1f},{-b:.1f}" for a, b in zip(X * s, Y * s)))

def check(drv, T, T0):
    """Check: rebuilt order against the official position at the end of each lap (share of identical laps)."""
    ok = tot = 0
    for D in drv:
        L = D["laps"]
        for i in range(len(L["n"])):
            if L["pos"][i] is None or L["t1"][i] is None: continue
            k = int((L["t1"][i] - T0) / DT)
            if k >= len(D["prog"]) or k < 0: continue
            f = lambda E: E["prog"][min(k, E["b"] - 1)]
            r = 1 + sum(1 for E in drv if E is not D and f(E) > f(D) + .5); tot += 1; ok += r == int(L["pos"][i])
    return round(ok / max(tot, 1), 3)

def one(args):
    rdir, year, gp, race, res, work, di, geo, circ, out = args
    try:
        h, d = build(rdir, year, gp, race, res, work, di, geo, circ, out)
        return gp, index_entry(h, d["kb"]), d, None
    except Exception as e:
        import traceback
        return gp, None, None, f"{type(e).__name__}: {e}\n{traceback.format_exc()[-900:]}"

def one_session(a):
    rdir, year, gp, race, res, work, circ, out, kind, rp = a
    try:
        h, d = build(rdir, year, gp, race, res, work, {}, None, circ, out, kind, Base(rp))
        w = next((x for x in h["drivers"] if x["pos"] == 1), None); b = [x for x in (w or {}).get("q") or [] if x]
        return kind, [d["kb"], w["ln"] if w else None, b[-1] if b else None, w["col"] if w else None, h["day"]], None
    except Exception as e:
        import traceback
        return kind, None, f"{type(e).__name__}: {e} {traceback.format_exc()[-400:]}"

def sessions(a, index, seen, years, base):
    """Practice, qualifying and sprint of every race already built. New or changed ones only."""
    from concurrent.futures import ProcessPoolExecutor
    n, bad = 0, []
    for y in years:
        if not exists(f"https://github.com/TracingInsights/{y}.git"): continue
        d = repo(a.work, f"https://github.com/TracingInsights/{y}.git", f"r{y}"); have = {}
        for q in sh("git", "-c", "core.quotepath=off", "ls-tree", "-r", "--name-only", "HEAD", cwd=d).split("\n"):
            p = q.split("/")
            if len(p) == 4 and p[1] in SESSIONS and p[3].endswith("_tel.json"): have.setdefault(p[0], set()).add(p[1])
        for gp, ses in sorted(have.items()):
            e = index.get((y, slug(gp))); rp = os.path.join(a.out, str(y), f"{slug(gp)}.bin")
            if not e or not os.path.exists(rp) or (a.only and a.only != gp): continue
            old = (TODAY - dt.date.fromisoformat(e["d"])).days > RECENT; todo = []
            for s in sorted(ses):
                k = "s" if s == "Sprint Qualifying" and y == 2021 else SESSIONS[s]; out = os.path.join(a.out, str(y), f"{slug(gp)}-{k}.{a.ext}"); done = k in e.get("ss", {}) and os.path.exists(out)
                if done and old and not a.force: continue
                src = sh("git", "rev-parse", f"HEAD:{gp}/{s}", cwd=d).strip(); was = seen.get(f"{y}/{slug(gp)}-{k}", {})
                if not a.force and (was.get("failed") == src or done and was.get("src") == src): continue
                todo.append((s, k, out, src))
            if not todo: continue
            try:
                sh("git", "sparse-checkout", "set", "--no-cone", *[f"/{gp}/{s}/" for s, *_ in todo], "!*.mp3", "!*.bin", cwd=d); sh("git", "checkout", "-q", cwd=d)
                q = next((p for p in glob.glob(f"{base}/seasons/{y}/races/*/race.yml") if str(yaml_load(p)["date"]) == e["d"]), None)
                if not q: raise ValueError("race not in the calendar")
                race = yaml_load(q); sp = os.path.join(os.path.dirname(q), "sprint-race-results.yml"); res = (yaml_load(sp) or []) if os.path.exists(sp) else []
                cp = f"{base}/circuits/{race['circuitId']}.yml"; circ = yaml_load(cp) if os.path.exists(cp) else None
                with ProcessPoolExecutor(min(len(todo), os.cpu_count() or 1)) as ex: R = list(ex.map(one_session, [(os.path.join(d, gp, s), y, gp, race, res if k == "s" else [], a.work, circ, out, k, rp) for s, k, out, _ in todo]))
            except Exception as x: bad.append(f"{y} {gp}"); print("FAILED", y, gp, "sessions", type(x).__name__, x, str(getattr(x, "stderr", ""))[-300:], flush=True); continue
            for (s, k, out, src), (_, info, err) in zip(todo, R):
                if err: print("no", s, "for", y, gp, err, flush=True); seen[f"{y}/{slug(gp)}-{k}"] = dict(failed=src); continue
                e.setdefault("ss", {})[k] = info; seen[f"{y}/{slug(gp)}-{k}"] = dict(src=src); n += 1
            print(y, gp, json.dumps(e.get("ss", {})), flush=True)
            json.dump(sorted(index.values(), key=lambda e: (e["y"], e["r"])), open(os.path.join(a.out, "index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        if a.prune: shutil.rmtree(d, ignore_errors=True)
    return n

def home(out, base, index):
    """data/home.json, what the first page tells: championships, calendar and the official facts of every race.
    tools/moments.mjs then adds what only the replay knows: overtakes, stops, moments worth watching"""
    p = os.path.join(out, "home.json"); H = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}; old = json.dumps(H, sort_keys=True); H.setdefault("races", {}); H.setdefault("seasons", {})
    names = {}
    def name(kind, i):
        if (kind, i) not in names:
            q = f"{base}/{kind}/{i}.yml"; names[kind, i] = (yaml_load(q) or {}) if os.path.exists(q) else {}
        return names[kind, i]
    person = lambda i: name("drivers", i).get("name") or str(i).replace("-", " ").title()
    rd = lambda q: (yaml_load(q) or []) if os.path.exists(q) else []
    cal = []
    for y in sorted({e["y"] for e in index.values()} | {TODAY.year, TODAY.year + 1}):
        races = sorted(glob.glob(f"{base}/seasons/{y}/races/*/race.yml")); last = {}; day = {e["d"]: e for e in index.values() if e["y"] == y}
        for q in races:
            r = yaml_load(q); d = os.path.dirname(q); e = day.get(str(r["date"])); res = rd(d + "/race-results.yml")
            for x in res: last[x["driverId"]] = x["constructorId"]
            if r["date"] >= TODAY - dt.timedelta(days=4) and not res:
                gp = name("grands-prix", r["grandPrixId"]).get("fullName") or r["grandPrixId"]; c = name("circuits", r["circuitId"])
                cal.append(dict(y=y, r=r["round"], gp=gp, cid=r["circuitId"], c=c.get("name"), d=str(r["date"]), t=(f"{r['time'] // 60:02d}:{r['time'] % 60:02d}" if isinstance(r["time"], int) else str(r["time"])) if r.get("time") else None, sp=1 if r.get("sprintRaceDate") else 0))
            if not e: continue
            pole = next((x for x in rd(d + "/qualifying-results.yml") if str(x.get("position")) == "1"), None); fl = next((x for x in rd(d + "/fastest-laps.yml") if str(x.get("position")) == "1"), None); dd = next((x for x in rd(d + "/driver-of-the-day-results.yml") if str(x.get("position")) == "1"), None)
            two = next((x for x in res if str(x.get("position")) == "2"), None); o = H["races"].setdefault(f"{y}-{e['s']}", {})
            o.update(pole=[person(pole["driverId"]), pole.get("q3") or pole.get("time") or pole.get("q1")] if pole else None, fl=[person(fl["driverId"]), str(fl["time"]), fl.get("lap")] if fl else None, dd=person(dd["driverId"]) if dd else None, gap=str(two["gap"]) if two and two.get("gap") else None,
                     lead=len({x["driverId"] for x in rd(d + "/leading-laps.yml")}) or None, dnf=sum(1 for x in res if str(x.get("position")) == "DNF"), up=max(([int(x["gridPosition"]) - int(x["position"]), person(x["driverId"])] for x in res if str(x.get("position")).isdigit() and str(x.get("gridPosition")).isdigit()), default=None))
        if not day: continue
        st = lambda k: rd(f"{base}/seasons/{y}/{k}-standings.yml"); wins = {}
        for e in day.values():
            if e["win"]: wins[e["win"][0]["fn"] + " " + e["win"][0]["ln"]] = wins.get(e["win"][0]["fn"] + " " + e["win"][0]["ln"], 0) + 1
        H["seasons"][str(y)] = dict(n=len(day), of=len(races), dr=[[x["driverId"], person(x["driverId"]), last.get(x["driverId"]), x["points"], wins.get(person(x["driverId"]), 0)] for x in st("driver")], co=[[x["constructorId"], name("constructors", x["constructorId"]).get("name") or x["constructorId"], x["points"]] for x in st("constructor")],
                                    col=H["seasons"].get(str(y), {}).get("col", {}))
    H["next"] = sorted(cal, key=lambda x: x["d"])[:30]
    if json.dumps(H, sort_keys=True) != old: json.dump(H, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); return True
    return False

def main():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--update", action="store_true", help="current season only: add new races, refresh the recent ones whose source changed")
    ap.add_argument("--year", type=int, action="append"); ap.add_argument("--only"); ap.add_argument("--force", action="store_true")
    ap.add_argument("--out", default=os.path.join(here, "data")); ap.add_argument("--work", default=os.path.join(here, "_work")); ap.add_argument("--ext", default="bin")
    ap.add_argument("--sessions", action="store_true", help="only practice, qualifying and sprint of the races already built")
    ap.add_argument("--prune", action="store_true", help="delete the raw data of each season once built")
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True); os.makedirs(a.out, exist_ok=True)
    ixp, stp, failp = os.path.join(a.out, "index.json"), os.path.join(a.out, "state.json"), os.path.join(a.work, "failed.txt")
    index = {(e["y"], e["s"]): e for e in json.load(open(ixp, encoding="utf-8"))} if os.path.exists(ixp) else {}
    state = json.load(open(stp, encoding="utf-8")) if os.path.exists(stp) else {}; seen = state.setdefault("races", {})
    if os.path.exists(failp): os.remove(failp)
    years = a.year or ([TODAY.year - 1] if TODAY.month <= 2 else []) + [TODAY.year] if a.update or a.year else YEARS

    # which races need work
    todo = []; base = f1db(a.work)
    for y in [] if a.sessions else years:
        if not exists(f"https://github.com/TracingInsights/{y}.git"): print(y, "no data published yet"); continue
        d, races = season_races(a.work, y); cal = {}
        for p in glob.glob(f"{base}/seasons/{y}/races/*/race.yml"):
            r = yaml_load(p); r["_dir"] = os.path.dirname(p); cal[str(r["date"])] = r
        for gp in races:
            if a.only and a.only != gp: continue
            k = (y, slug(gp)); key = f"{y}/{k[1]}"; out = os.path.join(a.out, str(y), f"{k[1]}.{a.ext}"); done = k in index and os.path.exists(out)
            old = done and (TODAY - dt.date.fromisoformat(index[k]["d"])).days > RECENT
            if old and not a.force: continue
            src = sh("git", "rev-parse", f"HEAD:{gp}/Race", cwd=d).strip(); rp = next((os.path.join(r["_dir"], "race-results.yml") for r in cal.values() if done and str(r["date"]) == index[k]["d"]), None)
            now = dict(src=src, res=hashlib.sha1(open(rp, "rb").read()).hexdigest() if rp and os.path.exists(rp) else None); was = seen.get(key, {})
            if not a.force:
                if done and now["src"] == was.get("src") and now["res"] == was.get("res"): continue
                if not done and was.get("failed") == src: print(key, "still failing on unchanged data, skipped"); continue
            todo.append((y, gp, key, d, cal, out, src))
    print(len(todo), "races to build")

    built, fails = [], []
    if todo:
        geop = os.path.join(a.work, "circuits.geojson")
        if not os.path.exists(geop): urllib.request.urlretrieve("https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson", geop)
        geo = json.load(open(geop, encoding="utf-8")); repo(a.work, "https://github.com/TUMFTM/racetrack-database.git", "tum")
        if not os.path.isdir(os.path.join(a.work, "tum", "tracks")): sh("git", "checkout", "-q", cwd=os.path.join(a.work, "tum"))
    for n, (y, gp, key, d, cal, out, src) in enumerate(todo):
        err = rp = None
        try:
            rdir = fetch_race(d, gp)
            try: day = json.load(open(os.path.join(rdir, "session_info.json"), encoding="utf-8"))["session_info"]["StartDate"][:10]
            except Exception: day = json.load(open(glob.glob(rdir + "/*/laptimes.json")[0]))["lSD"][0][:10]
            race = cal.get(day) or min(cal.values(), key=lambda r: abs((r["date"] - dt.date.fromisoformat(day)).days), default=None)
            if race is None or abs((race["date"] - dt.date.fromisoformat(day)).days) > 4: raise ValueError(f"no race near {day} in the official calendar")
            rp = os.path.join(race["_dir"], "race-results.yml"); res = yaml_load(rp) if os.path.exists(rp) else []
            cp = f"{base}/circuits/{race['circuitId']}.yml"; circ = yaml_load(cp) if os.path.exists(cp) else None
            _, e, dg, err = one((rdir, y, gp, race, res or [], a.work, {}, geo, circ, out))
        except (subprocess.CalledProcessError, urllib.error.URLError, ConnectionError, TimeoutError) as x: err = f"{type(x).__name__}: {x}"; src = None      # network trouble: try again at the next run
        except Exception as x: err = f"{type(x).__name__}: {x}"
        if err:
            fails.append(key); print("FAILED", y, gp, err, flush=True)
            if src and (y, slug(gp)) not in index: seen[key] = dict(failed=src)
            continue
        if index.get((y, slug(gp)), {}).get("ss"): e["ss"] = index[(y, slug(gp))]["ss"]
        index[(y, slug(gp))] = e; built.append(e); seen[key] = dict(src=src, res=hashlib.sha1(open(rp, "rb").read()).hexdigest() if os.path.exists(rp) else None)
        print(y, gp, json.dumps(dg), e["win"][0]["c"] if e["win"] else "-", flush=True)
        json.dump(sorted(index.values(), key=lambda e: (e["y"], e["r"])), open(ixp, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        if a.prune and (n + 1 == len(todo) or todo[n + 1][0] != y):
            if a.ext == "bin": radio.update(a.out, [e for e in built if e["y"] == y], a.work)
            shutil.rmtree(d, ignore_errors=True)
    if built and not a.prune and a.ext == "bin": print(radio.update(a.out, built, a.work), "radio messages")

    more = sessions(a, index, seen, years, base) if a.sessions or a.update else 0
    if more: print(more, "practice, qualifying and sprint sessions built")

    if a.ext == "bin" and home(a.out, base, index): print("first page updated")

    # the date is refreshed at least once a month, so the site can tell when the data was last checked
    last = state.get("checked")
    if built or fails or more or not last or (TODAY - dt.date.fromisoformat(last)).days >= 28:
        state["checked"] = str(TODAY); state["races"] = {k: v for k, v in sorted(seen.items()) if v.get("failed") or (k.split("/")[0] in (str(TODAY.year), str(TODAY.year - 1)))}
        json.dump(state, open(stp, "w", encoding="utf-8"), indent=1)
    if fails: open(failp, "w").write("\n".join(fails))
    print("done:", len(index), "races in total,", len(built), "built,", len(fails), "failed")

if __name__ == "__main__":
    main()
