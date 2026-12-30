#!/usr/bin/env python3
"""Team radio index: for each race already built, time (seconds from the start of the data), driver and file name.
The audio is not copied: the site plays it straight from the public TracingInsights archive.
build_data.py calls this for every race it builds; run it by hand to rebuild the whole index:
  python3 tools/radio.py --data data --work _work [--force]"""
import argparse, datetime as D, gzip, json, os, re, struct, subprocess, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

RAW = "https://raw.githubusercontent.com/TracingInsights"


def header(p):
    b = gzip.decompress(open(p, "rb").read()); n = struct.unpack("<I", b[:4])[0]
    return json.loads(b[4:4 + n])


def fetch(e):
    try:
        with urllib.request.urlopen(f"{RAW}/{e['y']}/main/{urllib.parse.quote(e['gp'])}/Race/team_radio.json", timeout=40) as r: return e, json.load(r)
    except (urllib.error.URLError, ValueError, TimeoutError): return e, None


def names(d):
    """files present in a clone of the archive (None if the clone is missing)"""
    if not os.path.isdir(d + "/.git"): return None
    r = subprocess.run(["git", "-c", "core.quotepath=off", "ls-tree", "-r", "--name-only", "HEAD"], cwd=d, capture_output=True, text=True)
    return set(r.stdout.split("\n")) if r.returncode == 0 else None


def times(e, d, h, have):
    t0 = D.datetime.fromisoformat(h["utc"].rstrip("Z")).replace(tzinfo=None); known = {x["c"] for x in h["drivers"]}; out = []
    for c, dt, f in zip(d["drv"], d["date"], d["file"]):
        if c not in known or (have is not None and f"{e['gp']}/Race/{f}" not in have): continue
        s = re.sub(r"([+-]\d\d:?\d\d|Z)$", "", dt); s = re.sub(r"(\.\d{1,6})\d*$", r"\1", s)
        t = (D.datetime.fromisoformat(s) - t0).total_seconds()
        if -400 < t < h["dur"] + 900: out.append([round(t, 1), c, f.split("/")[-1][:-4]])
    out.sort()
    return out


def update(data, races, work):
    """refreshes the index of the given races (entries of index.json); returns how many messages were found"""
    n = 0; os.makedirs(f"{data}/radio", exist_ok=True)
    for y in sorted({e["y"] for e in races}):
        p = f"{data}/radio/{y}.json"; old = json.load(open(p)) if os.path.exists(p) else {}; have = names(f"{work}/r{y}")
        with ThreadPoolExecutor(6) as ex: got = [(e, d) for e, d in ex.map(fetch, [e for e in races if e["y"] == y]) if d]
        for e, d in got:
            h = header(f"{data}/{y}/{e['s']}.bin")
            if h.get("utc"): old[e["s"]] = times(e, d, h, have); n += len(old[e["s"]])
        json.dump({k: v for k, v in sorted(old.items()) if v}, open(p, "w"), separators=(",", ":"))
    return n


def main():
    a = argparse.ArgumentParser(); a.add_argument("--data", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")); a.add_argument("--work", default="_work"); a.add_argument("--force", action="store_true"); a = a.parse_args()
    todo = []
    for e in json.load(open(f"{a.data}/index.json")):
        p = f"{a.data}/radio/{e['y']}.json"
        if a.force or not os.path.exists(p) or e["s"] not in json.load(open(p)): todo.append(e)
    print(update(a.data, todo, a.work), "messages in", len(todo), "races")


if __name__ == "__main__": main()
