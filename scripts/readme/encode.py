"""
Frames to the animated WebP files of the README.

    python scripts/readme/encode.py <frames-dir> [name,name,...]

WebP instead of GIF: full colour, soft transparency and 30 to 50 frames per
second in less space than the old GIFs took at 3 to 12. Every animation also
gets a still, which README.md serves to readers who ask for reduced motion.
"""
import sys
from pathlib import Path
from typing import Callable, Iterator

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
REC = Path(sys.argv[1])
OUT = ROOT / "assets" / "readme" / "motion"

Frame = tuple[Image.Image, float]  # picture, seconds on screen


def frames(clip: str) -> list[Path]:
    found = sorted((REC / clip).glob("*.png"))
    if not found:
        raise FileNotFoundError(f"no frames in {REC / clip}")
    return found


def read(path: Path, width: int) -> Image.Image:
    im = Image.open(path)
    im = im.convert("RGBA" if im.mode == "RGBA" and im.getextrema()[3][0] < 255 else "RGB")
    return im if im.width == width else im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def play(clip: str, fps: float, hold: float = 0.0, pick: Callable[[int], list[int]] | None = None) -> Callable[[int], Iterator[Frame]]:
    """A recording as it is. `hold` rests on the last picture, `pick` chooses the frames."""
    def run(width: int) -> Iterator[Frame]:
        files = frames(clip)
        chosen = pick(len(files)) if pick else list(range(len(files)))
        for k in chosen:
            yield read(files[k], width), 1 / fps + (hold if k == chosen[-1] else 0)
    return run


def tour(width: int) -> Iterator[Frame]:
    """The first ten of eighteen stops: 0.9 s of movement at 30 fps, then half a second at 10 fps."""
    for k, f in enumerate(frames("tour")[:320]):
        beat = k % 32
        yield read(f, width), (1 / 30 if beat < 27 else 0.1) + (0.45 if beat == 31 else 0)


def wipe(a: Image.Image, b: Image.Image, u: float) -> Image.Image:
    """b comes in from the left behind a soft edge."""
    soft = 0.10
    x = np.linspace(0, 1, a.width)[None, :, None]
    e = u * u * (3 - 2 * u) * (1 + soft)
    m = np.clip((e - x) / soft, 0, 1)
    return Image.fromarray((np.asarray(a) * (1 - m) + np.asarray(b) * m + 0.5).astype(np.uint8))


def languages(width: int) -> Iterator[Frame]:
    """Ten of the thirty languages, then the light theme, and back to the start."""
    stills = [read(f, width) for f in frames("stills")]
    order = [*range(len(stills)), 0]
    for i, j in zip(order, order[1:]):
        yield stills[i], 1.5 if i == len(stills) - 1 else 0.85
        for k in range(1, 15):
            yield wipe(stills[i], stills[j], k / 15), 1 / 30


def dive_cut(n: int) -> list[int]:
    """Opens on the front rank, up into the clouds, then the way down again at double speed."""
    return [*range(326, n), *range(0, 126, 2), *range(126, 258)]


def from_the_line_up(n: int) -> list[int]:
    """The same loop, but the first picture shows everyone instead of an empty strip."""
    return [*range(150, n), *range(150)]


# With a moving camera nothing carries over from one frame to the next: storing each
# frame whole is as small as storing changes, and no blocks are left behind.
WHOLE = {"rimuru-power", "rimuru-gaze", "dive", "cinema"}

#             source, width, quality, second of the still
CLIPS: dict[str, tuple[Callable[[int], Iterator[Frame]], int, int, float]] = {
    "rimuru-power": (play("Header", 48), 1000, 64, 3.2),
    "rimuru-asal": (play("Contents", 30), 560, 80, 1.2),
    "rimuru-gaze": (play("Footer", 40), 720, 70, 0.5),
    "slime": (play("slime", 50), 240, 82, 0.5),
    "cast": (play("cast", 30, pick=from_the_line_up), 1320, 72, 0.0),
    "dive": (play("dive", 30, pick=dive_cut), 800, 36, 1.0),
    "war": (play("war", 30, hold=1.6), 960, 62, 10.0),
    "front-split": (play("front-split", 30, hold=1.2), 660, 58, 6.0),
    "front-gate": (play("front-gate", 30, hold=1.2), 660, 58, 4.5),
    "front-pocket": (play("front-pocket", 30, hold=1.2), 660, 58, 1.0),
    "front-night": (play("front-night", 30, hold=1.2), 660, 58, 5.0),
    "cinema": (play("cinema", 30, pick=lambda n: [*range(0, 150), *range(168, 296)]), 880, 46, 2.0),
    "tour": (tour, 1024, 70, 9.0),
    "languages": (languages, 1024, 72, 0.0),
}


def encode(name: str) -> None:
    source, width, quality, still_at = CLIPS[name]
    pictures, seconds = map(list, zip(*source(width)))
    ends = np.round(np.cumsum(seconds) * 1000).astype(int)  # whole milliseconds, without drift
    durations = np.diff(ends, prepend=0).tolist()
    path = OUT / f"{name}.webp"
    pictures[0].save(path, save_all=True, append_images=pictures[1:], duration=durations, loop=0, quality=quality, alpha_quality=90, method=5, **(dict(kmin=0, kmax=1) if name in WHOLE else dict(kmin=9998, kmax=9999)))
    still = pictures[int(np.searchsorted(ends, still_at * 1000))]
    still.save(OUT / "still" / f"{name}.webp", quality=min(90, quality + 14), method=6)
    print(f"{name:13} {len(pictures):4} frames {ends[-1] / 1000:5.1f} s {still.width}x{still.height} {path.stat().st_size / 1e6:6.2f} MB", flush=True)


(OUT / "still").mkdir(parents=True, exist_ok=True)
for clip in sys.argv[2].split(",") if len(sys.argv) > 2 else CLIPS:
    encode(clip)
total = sum(f.stat().st_size for f in OUT.glob("*.webp"))
print(f"{'all':13} {total / 1e6:.1f} MB")
