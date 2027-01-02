"""
Smoother Rimuru GIFs for the README.

    python scripts/readme/memes.py <work-dir> <realesrgan-ncnn-vulkan.exe> <rife-ncnn-vulkan.exe>

The originals in "Sources of Truth/GIF Assets" stay as they are. Each one is:
  1. split into frames, without the repeated ones (anime is drawn on twos and
     threes, and the GIF repeats them unevenly, which is what stutters),
  2. cleaned of GIF dithering and enlarged to 2x (Real-ESRGAN, anime video model),
  3. filled in with in-between frames at an even rate (RIFE 4.6), never across a cut,
  4. closed into a loop that does not jump.
Frames land in <work-dir>/<name>/film as PNG, ready for encode.py.
"""
import shutil
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "Sources of Truth" / "GIF Assets"
WORK, ESRGAN, RIFE = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])

# still: mean difference under which a frame is a repeat. cut: over which it is a new shot.
# leap: over which two drawings are too far apart to draw between (beams flash across the face).
# beat: film frames per drawing in each shot, when the source rate is known (24 fps, on ones then on twos).
CLIPS = {
    "Header": dict(fps=48, still=3.0, cut=75, loop="cut", leap=19.0, beat=(2, 4)),
    "Contents": dict(fps=30, still=0.0, cut=999, loop="swing"),
    "Footer": dict(fps=40, still=1.3, cut=999, loop="blend"),
}


def run(*args: object) -> None:
    subprocess.run([str(a) for a in args], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def between(a: Path, b: Path, out: Path, u: float) -> None:
    """RIFE reads the step with the system locale: some expect 0.5, others 0,5."""
    for step in (str(u), str(u).replace(".", ",")):
        subprocess.run([str(RIFE), "-0", str(a), "-1", str(b), "-o", str(out), "-m", str(RIFE.parent / "rife-v4.6"), "-s", step], capture_output=True)
        if out.exists():
            return
    raise RuntimeError(f"RIFE wrote nothing for {out.name}")


# 4x, then half of that: cleaner than asking the model for 2x.
MODEL = ["-n", "realesr-animevideov3", "-s", 4, "-t", 100, "-f", "png", "-m", ESRGAN.parent / "models"]


def enlarge(small: Path, big: Path) -> None:
    """Checks the 4x picture against its source (a busy GPU can lose tiles), redoes it if needed, and halves it."""
    before = cv2.imread(str(small)).astype(np.float32)
    for _ in range(12):
        p = cv2.imread(str(big)) if big.exists() else None
        if p is not None:
            d = np.abs(cv2.resize(p, before.shape[1::-1], interpolation=cv2.INTER_AREA) - before)
            if cv2.blur(d.mean(axis=2), (48, 48)).max() < 30:
                cv2.imwrite(str(big), cv2.resize(p, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA))
                return
        run(ESRGAN, "-i", small, "-o", big, *MODEL)
    raise RuntimeError(f"{small} would not enlarge cleanly")


def fresh(path: Path) -> Path:
    shutil.rmtree(path, ignore_errors=True)
    path.mkdir(parents=True)
    return path


def times(gif: Path) -> list[float]:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "packet=duration_time", "-of", "csv=p=0", str(gif)], check=True, capture_output=True, text=True).stdout
    t, at = [], 0.0
    for d in out.split():
        t.append(at)
        at += float(d.strip(","))
    return [*t, at]


def make(name: str, fps: int, still: float, cut: float, loop: str, leap: float = 999.0, beat: tuple[int, ...] = ()) -> None:
    gif, home = SOURCE / f"{name}.gif", WORK / name
    raw, keep, big = fresh(home / "raw"), fresh(home / "keep"), home / "big"
    run("ffmpeg", "-v", "error", "-i", gif, "-fps_mode", "passthrough", raw / "%05d.png")
    frames = sorted(raw.glob("*.png"))
    stamp = times(gif)
    soft = [cv2.GaussianBlur(cv2.imread(str(f)), (5, 5), 0).astype(np.float32) for f in frames]

    kept: list[tuple[float, int]] = []  # (time, shot)
    moved: list[float] = []  # difference from the drawing before
    shot, last = 0, None
    for i, f in enumerate(frames):
        d = 999.0 if last is None else float(np.abs(soft[i] - last).mean())
        if last is not None and d < still:
            continue
        if last is not None and d > cut:
            shot += 1
        shutil.copy(f, keep / f"{len(kept):05d}.png")
        kept.append((stamp[i], shot))
        moved.append(d)
        last = soft[i]
    end = stamp[len(frames)]
    if beat:
        t, even = 0, []
        for _, n in kept:
            even.append((t / fps, n))
            t += beat[n]
        kept, end = even, t / fps
    large = [big / f.name for f in sorted(keep.glob("*.png"))]
    if not (home / "enlarged").exists():  # the slow step, kept for the next run
        run(ESRGAN, "-i", keep, "-o", fresh(big), *MODEL)
        for f in large:
            enlarge(keep / f.name, f)
        (home / "enlarged").touch()

    cache = fresh(home / "between")

    def at(t: float) -> np.ndarray:
        """The picture at time t, drawn by RIFE when no frame exists there."""
        i = max(k for k, (s, _) in enumerate(kept) if s <= t + 1e-6)
        if i + 1 >= len(kept) or kept[i + 1][1] != kept[i][1]:
            return cv2.imread(str(large[i]))
        u = (t - kept[i][0]) / (kept[i + 1][0] - kept[i][0])
        if moved[i + 1] > leap:
            return cv2.imread(str(large[i]))
        step = round(u * 16)  # sixteen positions between two drawings are enough, and repeat
        if step in (0, 16):
            return cv2.imread(str(large[i + step // 16]))
        out = cache / f"{i:05d}_{step:02d}.png"
        if not out.exists():
            between(large[i], large[i + 1], out, step / 16)
        return cv2.imread(str(out))

    film = fresh(home / "film")
    last_t = kept[-1][0]
    if loop == "swing":  # there and back on a sine, so neither end stops hard
        n = round(2.4 * fps)
        ts = [last_t * (0.5 - 0.5 * np.cos(2 * np.pi * k / n)) for k in range(n)]
        pictures = [at(t) for t in ts]
    elif loop == "blend":  # the last stretch dissolves into the first
        n, over = round(last_t * fps), round(0.45 * fps)
        pictures = [at(k / fps) for k in range(n)]
        tail = pictures[n - over:]
        for k in range(over):
            u = (k + 1) / (over + 1)
            u = u * u * (3 - 2 * u)
            pictures[k] = cv2.addWeighted(tail[k], 1 - u, pictures[k], u, 0)
        pictures = pictures[: n - over]
    else:  # the film itself ends on a cut
        pictures = [at(k / fps) for k in range(round(end * fps))]
    for k, p in enumerate(pictures):
        cv2.imwrite(str(film / f"{k:05d}.png"), p)
    print(f"{name}: {len(frames)} frames, {len(kept)} distinct, {len(pictures)} at {fps} fps, {large and cv2.imread(str(large[0])).shape[1::-1]}")


for clip, options in CLIPS.items():
    if len(sys.argv) < 5 or clip in sys.argv[4].split(","):
        make(clip, **options)
