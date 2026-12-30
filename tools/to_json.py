#!/usr/bin/env python3
"""Converts the .bin packages to .json (text) for hosts that do not serve binary files. Usage: to_json.py <data> <output>
The page then needs window.DATA_EXT = "json" before its scripts."""
import glob, os, shutil, sys
import numpy as np
AB = np.array([c for c in range(33, 127) if c not in (34, 92, 39)], np.uint8)     # 91 characters that are safe in JSON

def text(b):
    bits = np.unpackbits(np.frombuffer(b, np.uint8), bitorder="little")
    bits = np.r_[bits, np.zeros(-len(bits) % 13, np.uint8)].reshape(-1, 13)
    v = bits @ (1 << np.arange(13))
    return np.c_[AB[v // 91], AB[v % 91]].tobytes().decode()

if __name__ == "__main__":
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    shutil.copy(os.path.join(src, "index.json"), dst)
    for p in glob.glob(os.path.join(src, "20*", "*.bin")):
        y = os.path.basename(os.path.dirname(p))
        os.makedirs(os.path.join(dst, y), exist_ok=True)
        b = open(p, "rb").read()
        with open(os.path.join(dst, y, os.path.basename(p)[:-4] + ".json"), "w") as f:
            f.write(f'[{len(b)},"{text(b)}"]\n')
