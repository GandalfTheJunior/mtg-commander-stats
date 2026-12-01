"""Generate the original worn walnut table-top study texture; no reference image is sampled.

Offline authoring tool: Python, NumPy and Pillow (not application dependencies).
Run from the repository root: python tools/ui/generate-table-wood.py

Every random field is built in the frequency domain, so the texture is periodic:
it repeats downwards (and sideways) without a seam and without a mirrored copy.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


SIZE = 2048
rng = np.random.default_rng(2026)
fy = np.fft.fftfreq(SIZE)[:, None]
fx = np.fft.fftfreq(SIZE)[None, :]
y, x = np.mgrid[:SIZE, :SIZE].astype(float)


def field(length_x, length_y):
    """Smooth periodic noise (std 1) with correlation lengths in pixels along x and y."""
    white = np.fft.fft2(rng.standard_normal((SIZE, SIZE)))
    gain = np.exp(-2 * np.pi ** 2 * ((fx * length_x) ** 2 + (fy * length_y) ** 2))
    noise = np.real(np.fft.ifft2(white * gain))
    return (noise - noise.mean()) / noise.std()


def wrapped(delta):
    """Shortest periodic distance, so knots and their flow wrap around the tile edges."""
    return (delta + SIZE / 2) % SIZE - SIZE / 2


# A gently wandering growth direction. Three knots of different size bend the
# fibres around them. They sit where the page leaves wood visible at the study's
# scale: beside the heading on every width, and in the desktop side margins.
warp = 18 * field(520, 300) + 5 * field(160, 70)
knot_tone = np.zeros_like(x)
for cx, cy, rx, ry in [(1150, 150, 62, 36), (1760, 1120, 50, 30), (240, 1700, 34, 21)]:
    px, py = wrapped(x - cx), wrapped(y - cy)
    # The fibres part around the knot like an eye: the slope of the displacement
    # stays below 1, so the grain spreads without folding over itself.
    spread = 1.7 * ry
    reach = np.exp(-0.5 * (px / (3.6 * rx)) ** 2) * np.exp(-np.abs(py) / (5 * ry))
    warp -= 0.9 * spread * np.tanh(py / spread) * reach
    dx, dy = px / rx, py / ry
    radius = np.sqrt(dx * dx + dy * dy)
    core = 1 / (1 + np.exp(np.minimum((radius - 0.62) / 0.06, 50)))
    rings = np.sin(14 * radius + 1.2 * field(20, 20)) * np.exp(-0.5 * (radius / 1.15) ** 6)
    rim = np.exp(-0.5 * ((radius - 1.0) / 0.1) ** 2)
    halo = np.exp(-0.5 * (radius / 1.9) ** 2)
    knot_tone += -18 * core - 12 * rim + 4.5 * rings * (1 - core) - 5 * halo

sample_y = (y + warp) % SIZE
lower = sample_y.astype(int)
upper = (lower + 1) % SIZE
fraction = sample_y - lower
columns = x.astype(int)


def fibre(length_x, length_y):
    """A noise field that follows the warped grain."""
    source = field(length_x, length_y)
    return source[lower, columns] * (1 - fraction) + source[upper, columns] * fraction


# Irregular fibres and pores (no boards, no evenly ruled stripes).
grain = 6.5 * fibre(320, 10) + 3.4 * fibre(200, 2.5) + 1.7 * fibre(110, 0.9) + 0.7 * fibre(40, 0.5)
pores = np.maximum(0, fibre(18, 0.7) - 1.3) * 11
# Growth lines follow the warped fibres; an integer count keeps them periodic.
phase = 2 * np.pi * 23 * sample_y / SIZE + 2.2 * fibre(260, 40)
growth = np.maximum(0, np.sin(phase)) ** 18 * (8 + 6 * fibre(500, 120))
# Patina: slow colour drift across the surface, and a few softly polished,
# slightly lighter areas where hands and cards have rubbed the finish.
patina = 5.5 * field(700, 520)
rubbed = 3.5 * np.maximum(0, field(520, 380) - 0.6)
tone = grain - pores - growth + patina + rubbed + knot_tone

# Light use: fine scratches in the finish (mostly along the grain), a few
# darker nicks and small dents. Each mark is drawn on all neighbouring tile
# copies, so marks that cross an edge continue on the opposite side.
light_marks = Image.new('L', (SIZE, SIZE))
dark_marks = Image.new('L', (SIZE, SIZE))
light_draw, dark_draw = ImageDraw.Draw(light_marks), ImageDraw.Draw(dark_marks)


def stroke(draw, points, value, width=1):
    for ox in (-SIZE, 0, SIZE):
        for oy in (-SIZE, 0, SIZE):
            draw.line([(px + ox, py + oy) for px, py in points], fill=value, width=width)


for _ in range(170):
    length = rng.uniform(25, 260)
    angle = rng.normal(0, 0.18) if rng.random() < 0.75 else rng.uniform(-np.pi, np.pi)
    start = rng.uniform(0, SIZE, 2)
    bend = rng.normal(0, 0.15)
    t = np.linspace(0, 1, 8)
    points = [(start[0] + np.cos(angle + bend * s) * length * s, start[1] + np.sin(angle + bend * s) * length * s) for s in t]
    stroke(light_draw, points, int(rng.uniform(70, 200)))
for _ in range(28):
    length = rng.uniform(8, 50)
    angle = rng.uniform(-np.pi, np.pi)
    start = rng.uniform(0, SIZE, 2)
    stroke(dark_draw, [tuple(start), (start[0] + np.cos(angle) * length, start[1] + np.sin(angle) * length)], int(rng.uniform(60, 140)))
for _ in range(45):
    cx, cy, r = *rng.uniform(0, SIZE, 2), rng.uniform(1.5, 4.5)
    for ox in (-SIZE, 0, SIZE):
        for oy in (-SIZE, 0, SIZE):
            dark_draw.ellipse([cx + ox - r, cy + oy - r * 0.7, cx + ox + r, cy + oy + r * 0.7], fill=int(rng.uniform(40, 100)))
light = np.asarray(light_marks.filter(ImageFilter.GaussianBlur(0.45)), dtype=float) / 255
dark = np.asarray(dark_marks.filter(ImageFilter.GaussianBlur(0.9)), dtype=float) / 255
# Scratches show most on the darker grain, and fade where the wood is already light.
tone += 20 * light * (1 - 0.5 * np.clip(grain / 12, 0, 1)) - 14 * dark
# Fine mottling of an old, slightly dulled finish.
tone += 1.4 * field(6, 5) + rng.normal(0, 0.8, (SIZE, SIZE))

rgb = np.stack([67 + tone * 1.05, 38 + tone * 0.8, 26 + tone * 0.58], axis=-1)
image = Image.fromarray(np.clip(np.round(rgb), 0, 255).astype(np.uint8))
target = Path(__file__).resolve().parents[2] / 'frontend/src/playground/wood-table/worn-walnut.webp'
image.save(target, 'WEBP', quality=84, method=6)
print(f'{target.name}: {SIZE}×{SIZE}, {target.stat().st_size} bytes')
