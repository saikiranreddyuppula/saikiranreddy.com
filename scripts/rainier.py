"""Rebuild the Rainier mesh samples and monochrome light map.

Run from the repo root with Python, NumPy, SciPy and Pillow. An optional
argument specifies a directory of cached x-y.png Terrarium tiles.
USGS elevation data via Mapzen terrain tiles, https://registry.opendata.aws/terrain-tiles/
https://github.com/tilezen/joerd/blob/master/docs/attribution.md
"""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom


def tile(x, y, cache):
    name = cache / f"{x}-{y}.png"
    if not name.exists():
        urlretrieve(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/{x}/{y}.png", name)
    return np.asarray(Image.open(name).convert("RGB"), dtype=np.float32) @ np.array(
        [256, 1, 1 / 256], dtype=np.float32) - 32768


with TemporaryDirectory() as tmp:
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else tmp)
    dem = np.block([[tile(x, y, folder) for x in range(2645, 2656)] for y in range(5767, 5778)])

# Center on Columbia Crest. Web Mercator pixels here are ~6.53 m.
out = Path("public/rainier")
cy, cx = np.unravel_index(dem.argmax(), dem.shape)
h = dem[cy-1280:cy+1280, cx-1280:cx+1280].copy()
assert h.shape == (2560, 2560)
# Sample more densely around the upper glaciers. Match the split in MountainScene.
axis = np.linspace(-1, 1, 257)
samples = 1279.5 + 1279.5 * axis * (.58 + .42 * axis**2)
mesh = map_coordinates(gaussian_filter(h, 1.5), np.meshgrid(samples, samples, indexing="ij"))
mesh.round().astype("<u2").tofile(out / "relief.bin")

# Add fine broken edges to rock faces while keeping the snowfields soft.
rng = np.random.default_rng(42)
def grain(size):
    return zoom(rng.standard_normal((size, size), dtype=np.float32), 2560/size, order=1)

slope = np.hypot(*np.gradient(h, 6.53))
rough = np.clip((slope - .26) * 2, 0, 1)
detail = grain(320) * 2 + grain(960) * 1.4 + grain(2560) * .65
surface = h + detail * (.20 + rough)
# A low sun from the east. Accumulate the horizon for each scanline.
rise = .37
ramp = np.arange(2560, dtype=np.float32)[None, :] * rise * 6.53
horizon = np.maximum.accumulate((surface - ramp)[:, ::-1], axis=1)[:, ::-1]
shadow = gaussian_filter(np.clip(1 - (horizon + ramp - surface) / 32, 0, 1), 1.8)
dz, dx = np.gradient(surface, 6.53)
incidence = (-dx + rise) / np.sqrt(1 + dx**2 + dz**2)
sun = np.clip(incidence, 0, 1)**.76 * shadow
exposure = np.clip(.7 + (h - gaussian_filter(h, 18)) / 45, .1, 1)
snow = np.clip((h - 2320) / 510 + .2 * grain(100) + .1 * detail, 0, 1)
snow *= np.clip(3.2 - 4 * slope - .3 * np.hypot(dx,dz) + .12 * detail, 0, 1)
rock = 7 + 17 * exposure + 72 * sun
ice = 22 + 44 * exposure + 184 * sun
luma = rock + snow * (ice - rock)
Image.fromarray(np.clip(luma, 0, 255).astype("uint8")).save(out / "light.jpg", quality=89, optimize=True)
