# Makes tex/wall.jpg: the relief of plaster and cast concrete, 2.4 m of it, tileable. R and G: normal, B: how light the surface is there
import numpy as np
from PIL import Image
N = 1024; r = np.random.default_rng(4)
fx = np.fft.fftfreq(N)[:, None] * N; fy = np.fft.fftfreq(N)[None, :] * N
def noise(lo, hi, p=1.0, ax=1.0, ay=1.0):
    f = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2) + 1e-6
    s = np.fft.fft2(r.standard_normal((N, N))) * f ** -p * np.exp(-(f / hi) ** 2) * (1 - np.exp(-(f / lo) ** 2))
    a = np.real(np.fft.ifft2(s)); return (a - a.mean()) / a.std()
def blur(a, s): return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * s / N) ** 2 * (fx ** 2 + fy ** 2))))
strokes = noise(3, 34, 1.7, 1.0, .5) * .8 + noise(3, 34, 1.7, .5, 1.0) * .7   # the trowel
grain = noise(60, 420, .4)
h = strokes * .9 + noise(2, 12, 1.3) * 1.1 + grain * .06
# pits left by air
p = np.zeros((N, N)); 
for _ in range(900): p[r.integers(N), r.integers(N)] = r.uniform(.3, 1)
pit = np.clip(blur(p, 2.2) * 30, 0, 1); h -= pit * 1.6
# hairline cracks: where two slow noises cross zero, only in some places
c1 = noise(2, 26, 1.1); c2 = noise(1, 5, 1.2); g = np.hypot(np.roll(c1, -1, 0) - c1, np.roll(c1, -1, 1) - c1) + 1e-4
crack = np.exp(-(c1 / g / 1.3) ** 2) * np.clip(c2 * 1.4 - .9, 0, 1); h -= crack * 1.2
s = 2.0; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
alb = .62 + .075 * noise(1, 7, 1.2) + .035 * strokes + .03 * grain - .26 * pit - .34 * crack
Image.fromarray((np.clip(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, alb], -1), 0, 1) * 255).astype('uint8')).save('tex/wall.jpg', quality=80, subsampling=0)
print(alb.mean(), alb.std(), n[..., 0].std())
