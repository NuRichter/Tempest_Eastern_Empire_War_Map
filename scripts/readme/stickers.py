"""
The two sticker loops of the README, drawn from the atlas's own art.

    python scripts/readme/stickers.py <frames-dir>

cast:  a slime hops along the edge, and the guide it passes pops up behind it.
slime: one slime, bouncing.
Both are RGBA with soft edges, so they sit on GitHub's light and dark pages.
Frames land in <frames-dir>/cast and <frames-dir>/slime, ready for encode.py.
"""
import math
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parents[2] / "public" / "assets" / "theme"
OUT = Path(sys.argv[1])
FPS = 30
S = 2  # drawn larger, then reduced: clean edges at sub-pixel positions

GUIDES = ["gobta", "ranga", "shuna", "hakurou", "treyni", "geld", "shion", "gazel", "gabiru", "benimaru", "milim", "souei", "veldora"]
TALL = {"ranga": 0.74, "geld": 0.84, "veldora": 0.86}  # the rest share one height


def fresh(name: str) -> Path:
    d = OUT / name
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    return d


# Once up, the guides stand still: what does not move costs nothing in the file.
def spring(t: float, hz: float = 2.3, damp: float = 0.36) -> float:
    """0 to 1 with a little overshoot."""
    if t <= 0:
        return 0.0
    w = 2 * math.pi * hz
    wd = w * math.sqrt(1 - damp * damp)
    left = math.exp(-damp * w * t)
    return 1.0 if left < 0.004 else 1 - left * (math.cos(wd * t) + damp * w / wd * math.sin(wd * t))


def hop(u: float) -> tuple[float, float]:
    """One hop, u from 0 to 1: (height 0..1, stretch). Squashed on the ground, long in the air."""
    ground = 0.24
    if u < ground:
        v = u / ground
        return 0.0, 1 - 0.2 * math.sin(math.pi * v)
    v = (u - ground) / (1 - ground)
    return 4 * v * (1 - v), 1 + 0.11 * abs(1 - 2 * v) * math.sin(math.pi * min(1, v * 6)) * (1 if v < 0.5 else math.sin(math.pi * min(1, (1 - v) * 6)))


def paste(canvas: Image.Image, art: Image.Image, cx: float, foot: float, w: float, h: float) -> None:
    """Stands `art` at `foot`. It may be partly or fully outside the picture."""
    im = art.resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS)
    x, y = round(cx - w / 2), round(foot - h)
    left, right = max(0, -x), min(im.width, canvas.width - x)
    if right > left:
        canvas.alpha_composite(im.crop((left, 0, right, im.height)), (x + left, y))


def load(path: str) -> Image.Image:
    im = Image.open(ART / path).convert("RGBA")
    return im.crop(im.getchannel("A").getbbox())


def cast() -> None:
    d = fresh("cast")
    W, H, EDGE, TALLEST = 1680 * S, 290 * S, 272 * S, 214 * S
    art = {g: load(f"guides/{g}.webp") for g in GUIDES}
    slime = load("chibi/slime-calm.webp")
    size = {g: (TALLEST * TALL.get(g, 1) * a.width / a.height, TALLEST * TALL.get(g, 1)) for g, a in art.items()}
    sw = 128 * S
    sh = sw * slime.height / slime.width
    gap = (W - sw * 1.15 - sum(w for w, _ in size.values())) / len(GUIDES)
    x, slots = 6 * S, {}
    for g in GUIDES:
        slots[g] = x + size[g][0] / 2
        x += size[g][0] + gap
    stops = [-sw] + [slots[g] for g in GUIDES] + [W - sw * 0.56]
    beat = 0.3  # seconds per hop
    hops = len(stops) - 1
    arrive = hops * beat
    leave = arrive + 2.6
    total = leave + len(GUIDES) * 0.045 + 0.5
    n = round(total * FPS)
    for k in range(n):
        t = k / FPS
        im = Image.new("RGBA", (W, H))
        for i, g in enumerate(GUIDES):
            up = spring(t - (i + 1) * beat + 0.06)
            down = min(1.0, max(0.0, (t - leave - i * 0.045) / 0.34))
            up -= down * down * (3 - 2 * down) * up
            if up <= 0.01:
                continue
            w, h = size[g]
            layer = art[g].resize((round(w), round(h)), Image.LANCZOS)
            top = round(EDGE - layer.height * up)
            seen = max(0, EDGE - top)
            layer = layer.crop((0, 0, layer.width, min(layer.height, seen)))
            im.alpha_composite(layer, (round(slots[g] - w / 2), max(0, top)))
        if t < arrive:
            i = int(t / beat)
            u = t / beat - i
            height, stretch = hop(u)
            go = 0 if u < 0.24 else (u - 0.24) / 0.76
            sx, lift = stops[i] + (stops[i + 1] - stops[i]) * go, height * 92 * S
        else:
            s = t - arrive
            sx, lift = stops[-1], 0
            stretch = 1 - 0.17 * math.exp(-4.2 * s) * math.sin(2 * math.pi * 2.6 * s)
            sx += max(0, t - leave) ** 2 * 900 * S
        paste(im, slime, sx, EDGE + 12 * S - lift, sw / math.sqrt(stretch), sh * stretch)
        im.resize((W // S, H // S), Image.LANCZOS).save(d / f"{k:05d}.png")
    print(f"cast: {n} frames, {total:.1f} s")


def slime() -> None:
    d = fresh("slime")
    art = load("chibi/slime-alert.webp")
    W, H, EDGE = 300 * S, 300 * S, 276 * S
    w = 200 * S
    h = w * art.height / art.width
    n = round(0.8 * 50)
    for k in range(n):
        height, stretch = hop(k / n)
        im = Image.new("RGBA", (W, H))
        shade = Image.new("RGBA", (W, H))
        r = (0.40 - 0.13 * height) * w
        ImageDraw.Draw(shade).ellipse((W / 2 - r, EDGE - 9 * S, W / 2 + r, EDGE + 9 * S), fill=(40, 62, 92, round(96 - 50 * height)))
        im.alpha_composite(shade.filter(ImageFilter.GaussianBlur(5 * S)))
        paste(im, art, W / 2, EDGE + 10 * S - height * 62 * S, w / math.sqrt(stretch), h * stretch)
        im.resize((W // S, H // S), Image.LANCZOS).save(d / f"{k:05d}.png")
    print(f"slime: {n} frames at 50 fps")


for name, draw in {"cast": cast, "slime": slime}.items():
    if len(sys.argv) < 3 or name in sys.argv[2].split(","):
        draw()
