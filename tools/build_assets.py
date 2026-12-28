"""Builds public/assets from the original CC0 scans (see ASSETS.md for sources).

usage: python tools/build_assets.py <enviropacks/asset dir> <three.js equirectangular dir>

Every material becomes two 1K WebP files so the shaders need only two samples per layer:
  <name>_c.webp   albedo (sRGB)
  <name>_n.webp   R,G = normal.xy (OpenGL)   B = roughness * AO
Asphalt, concrete, sand, gravel and corrugated steel have no scan in the pack, so they are synthesised here.
"""
import sys, cv2, numpy as np
from pathlib import Path
src, eq = Path(sys.argv[1]), Path(sys.argv[2])
out = Path(__file__).parent.parent / "public/assets"
N = 1024
rng = np.random.default_rng(7)

def load(p, gray=False):
    im = cv2.imread(str(p), 0 if gray else 1).astype(np.float32) / 255
    return cv2.resize(im, (N, N), interpolation=cv2.INTER_AREA)

def save(name, col, nxy, rough):
    q = lambda v: [cv2.IMWRITE_WEBP_QUALITY, v]
    cv2.imwrite(str(out / f"textures/{name}_c.webp"), (np.clip(col, 0, 1) * 255).astype(np.uint8), q(82))
    im = np.dstack([rough, nxy[..., 1], nxy[..., 0]])
    cv2.imwrite(str(out / f"textures/{name}_n.webp"), (np.clip(im, 0, 1) * 255).astype(np.uint8), q(86))

def grad(h):
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2

def normal(h, s):
    gx, gy = grad(h)
    v = np.dstack([-gx * s, gy * s, np.ones_like(h)])      # image y points down, OpenGL green points up
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v[..., :2] * .5 + .5

def noise(beta, lo=1, hi=1e9, aniso=(1, 1)):
    """Tileable spectral noise in 0..1; beta controls smoothness."""
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing="ij")
    f = np.sqrt((fx * aniso[0]) ** 2 + (fy * aniso[1]) ** 2)
    a = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** beta, 0)
    v = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * a))
    v = (v - v.mean()) / v.std()
    return np.clip(v / 6 + .5, 0, 1).astype(np.float32)

# ---- scans -------------------------------------------------------------------------------------
def scan(name, folder, stem, ao=True, tint=(1, 1, 1)):
    d = src / folder
    f = lambda *k: next((p for p in d.iterdir() for x in k if x in p.name), None)
    col = load(f("diff", "Color")) * np.array(tint[::-1], np.float32)
    n = load(f("nor_", "Normal"))
    nx, ny = n[..., 2], n[..., 1]
    disp = f("disp")
    if disp:                                                # detect DirectX-style green channel
        gx, gy = grad(cv2.GaussianBlur(load(disp, True), (0, 0), 2))
        cx, cy = np.corrcoef(nx.ravel(), -gx.ravel())[0, 1], np.corrcoef(ny.ravel(), gy.ravel())[0, 1]
        print(name, "normal check x %.2f y %.2f" % (cx, cy))
        if cy < -.05: ny = 1 - ny
    r = load(f("rough", "Rough"), True)
    a = f("_ao_", "_AO_")
    if a is not None: col *= (.45 + .55 * load(a, True))[..., None]
    save(name, col, np.dstack([nx, ny]), r)

scan("grass", "aerial_grass_rock_2k_jpg", "", tint=(.80, 1.0, .9))
scan("dirt", "forrest_ground_03_2k_jpg", "")
scan("mossrock", "mossy_rock_2k_jpg", "")
scan("rock", "rock_05_2k_jpg", "")
scan("sandstone", "sandstone_cracks_2k_jpg", "")
scan("planks", "brown_planks_04_2k_jpg", "")
scan("bark", "bark_brown_02_2k_jpg", "")
scan("metal", "Metal009_2K-JPG", "")

# ---- synthesised -------------------------------------------------------------------------------
def stones(n, rmin, rmax):
    h, tone = np.zeros((N, N), np.float32), np.full((N, N), .5, np.float32)
    for _ in range(n):
        x, y, r = rng.integers(0, N), rng.integers(0, N), rng.uniform(rmin, rmax)
        R = int(r) + 2
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1]
        t = rng.uniform(0, 3.14); e = rng.uniform(.65, 1)
        u, v = xx * np.cos(t) + yy * np.sin(t), (-xx * np.sin(t) + yy * np.cos(t)) / e
        d = np.maximum(np.abs(u) * .8 + np.abs(v) * .45, np.hypot(u, v)) / r
        b = np.clip(1 - d ** 3, 0, 1) * rng.uniform(.5, 1)
        iy, ix = (yy + y) % N, (xx + x) % N
        m = b > h[iy, ix]
        h[iy, ix] = np.where(m, b, h[iy, ix]); tone[iy, ix] = np.where(m, rng.uniform(.2, .95), tone[iy, ix])
    return h, tone

def cracks(count, seg, width):
    c = np.zeros((N, N), np.float32)
    for _ in range(count):
        p = rng.uniform(0, N, 2); a = rng.uniform(0, 6.28)
        for _ in range(seg):
            a += rng.normal(0, .45); q = p + np.array([np.cos(a), np.sin(a)]) * rng.uniform(8, 22)
            for ox in (-N, 0, N):
                for oy in (-N, 0, N):
                    cv2.line(c, tuple(int(v) for v in p + [ox, oy]), tuple(int(v) for v in q + [ox, oy]), 1.0, int(rng.integers(1, width + 1)), cv2.LINE_AA)
            p = q
    return cv2.GaussianBlur(c, (0, 0), .8)

rgb = lambda r, g, b: np.array([b, g, r], np.float32)
mix = lambda a, b, t: a + (b - a) * t[..., None]

h, tone = stones(26000, 2, 5.5); big = noise(1.6, 1, 60); cr = cracks(7, 60, 2)
base = mix(rgb(.12, .12, .125), rgb(.36, .35, .34), tone * np.clip(h * 1.6, 0, 1)) * (.75 + .5 * big)[..., None]
save("asphalt", base * (1 - .75 * cr)[..., None], normal(h * .8 - cr * 2, 1.7), .92 - .18 * h * (1 - big) + .05 * cr)

m, f, pits = noise(1.5, 1, 40), noise(.6, 20, 400), stones(900, 1, 3.4)[0]; cr = cracks(3, 55, 1); st = noise(1.3, 1, 200, (1, .12))
base = mix(rgb(.40, .39, .37), rgb(.62, .61, .58), np.clip(.55 * m + .3 * st + .15 * f, 0, 1) * 1.5 - .25)
save("concrete", base * (1 - .45 * pits - .55 * cr)[..., None], normal(f * .7 + m * 2 - pits * 1.2 - cr * 1.5, 2.2), .74 + .22 * m)

yy, xx = np.mgrid[0:N, 0:N] / N
warp = (noise(2.2, 1, 9) - .5) * 2.3
ph = (yy * 22 + warp * 3) % 1
rip = np.where(ph < .7, ph / .7, (1 - ph) / .3); rip = cv2.GaussianBlur(rip.astype(np.float32), (0, 0), 3)
g = noise(.1, 150, 512); m = noise(1.6, 1, 30)
save("sand", mix(rgb(.66, .47, .30), rgb(.86, .68, .47), np.clip(.45 * rip + .35 * g + .3 * m, 0, 1)), normal(rip * 7 + g * .8, 1.5), .86 + .1 * g)

h, tone = stones(9000, 5, 15); h2, t2 = stones(12000, 2, 5); h = np.maximum(h, h2 * .45); tone = np.where(h > .45, tone, t2); m = noise(1.6, 1, 30)
save("gravel", mix(rgb(.16, .145, .13), rgb(.55, .50, .45), np.clip(tone * h * 1.35, 0, 1)) * (.75 + .5 * m)[..., None], normal(h, 5.5), .95 - .1 * h)

wave = (.5 + .5 * np.sin(xx * 2 * np.pi * 16)); wave = np.clip(wave * 1.6 - .3, 0, 1).astype(np.float32); wave = cv2.GaussianBlur(np.tile(wave, (1, 3)), (0, 0), 2)[:, N:2 * N]
st, m = noise(1.1, 1, 300, (1, .05)), noise(1.5, 1, 50); seam = (yy * 2 % 1 < .008).astype(np.float32)
base = np.ones((N, N, 3), np.float32) * (.62 + .22 * st + .16 * m - .12 * (1 - wave) - .3 * seam)[..., None]
save("corrugated", base, normal(wave * 9 - seam * 3, 1.0), .42 + .3 * st)

# Road-marking / skid breakup mask and a general RGBA noise used by several shaders
cv2.imwrite(str(out / "textures/noise.webp"), (np.dstack([noise(1.6, 1, 60), noise(1.1, 2, 200), noise(.7, 8, 300)]) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92])

# ---- HDRIs: 1K, sun clipped (the sun is a real directional light in the simulator) ---------------
def hdri(name, p, w, clip):
    im = cv2.resize(cv2.imread(str(p), -1), (w, w // 2), interpolation=cv2.INTER_AREA)
    med = float(np.median(im)); im = np.minimum(im, med * clip)
    im *= .35 / max(float(im[: w // 4].mean()), 1e-5)        # common exposure: mean sky radiance = 0.35
    cv2.imwrite(str(out / f"hdri/{name}.hdr"), im.astype(np.float32))
hdri("day_industrial", src / "hdris/abandoned_tank_farm_02_2k.hdr", 1024, 14)
hdri("day_nature", eq / "spruit_sunrise_1k.hdr", 1024, 12)
hdri("day_city", eq / "venice_sunset_1k.hdr", 1024, 8)
hdri("day_desert", eq / "quarry_01_1k.hdr", 1024, 12)
hdri("sunset", src / "hdris/the_sky_is_on_fire_2k.hdr", 512, 14)
hdri("night", eq / "moonless_golf_1k.hdr", 512, 14)

# Water surface detail
h = noise(1.25, 3, 90)
save("water", np.ones((N, N, 3), np.float32) * h[..., None], normal(h * 60, .35), h)
