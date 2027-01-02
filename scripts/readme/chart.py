"""
The fate of the 1,010,100, as one picture for the README.

    python scripts/readme/chart.py <folder with Medium.ttf and Bold.ttf>

Drawn after Charles-Joseph Minard's map of Napoleon's march (1869): the width of
the band is the number of soldiers, left to right is time. Every number and hour
comes from public/data/ledger.json, and the script stops if they no longer add up.

Two files, for GitHub's light and dark pages, and the two link buttons. Text is IBM Plex Sans Condensed
(SIL Open Font License 1.1, https://github.com/google/fonts), stored as outlines
because an image in a README cannot load fonts.
"""
import base64
import io
import json
import sys
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FONTS = {w: TTFont(Path(sys.argv[1]) / f"{w}.ttf") for w in ("Medium", "Bold")}

# ---- numbers -------------------------------------------------------------

ledger = {p["eventId"]: p for p in json.loads((ROOT / "public/data/ledger.json").read_text("utf8"))["points"] if p["eventId"]}
when = {e: (p["frame"] - 6192) / 144 for e, p in ledger.items()}  # days from D+0 00:00
column = ledger["EVT-0530"]["committed"]
east = ledger["EVT-0502"]["committed"] - column
gate = ledger["EVT-0126"]["killed"]
airships = ledger["EVT-0116"]["killed"]
inside = ledger["EVT-0207"]["killed"] - gate
outside = ledger["EVT-0219"]["killed"] - ledger["EVT-0207"]["killed"]
revived = ledger["EVT-0220"]["revived"]
east_full = ledger["EVT-0525"]["gateForce"]
third = ledger["EVT-0540"]["committed"] - ledger["EVT-0502"]["committed"]
third_east = ledger["EVT-0546"]["killed"] - ledger["EVT-0341"]["killed"]
total = ledger["EVT-0547"]["killed"]
cohort = airships + (east_full - east)
assert column == inside + outside + (gate - airships) + cohort, "the column does not add up"
assert total == column + east + third == ledger["EVT-0547"]["committed"], "the dead do not add up"
assert revived == inside + outside

# ---- scales --------------------------------------------------------------

W, H = 1000, 444
WIDE = 32  # pixels per day from D-3 on, a fifth of that before
SPLIT = -3 + 15 / 24


def x(day: float) -> float:
    return round(250 + (day - SPLIT) * (WIDE if day > SPLIT else WIDE / 5), 1)


def px(soldiers: int) -> float:
    return soldiers / 5000


def num(n: int) -> str:
    return f"{n:,}".replace(",", ".")


# ---- drawing -------------------------------------------------------------

RED, GREEN, ON_RED, ON_GREEN = "#c9473d", "#2f9e7e", "#ffffff", "#07130f"


def text(s: str, tx: float, ty: float, size: float, fill: str, weight: str = "Medium", anchor: str = "start") -> str:
    font = FONTS[weight]
    glyphs, cmap, k = font.getGlyphSet(), font.getBestCmap(), size / font["head"].unitsPerEm
    names = [cmap[ord(c)] for c in s]
    width = sum(glyphs[n].width for n in names) * k
    at = tx - {"start": 0, "middle": width / 2, "end": width}[anchor]
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for n in names:
        glyphs[n].draw(TransformPen(pen, (k, 0, 0, -k, at, ty)))
        at += glyphs[n].width * k
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'


def band(d: str, soldiers: int, color: str = RED, march: bool = True) -> str:
    w = max(1.4, px(soldiers))
    out = f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w:g}"/>'
    if march and w > 4:
        out += f'<path class="m" d="{d}" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="{w:g}"/>'
    return out


def over(at: float, mid: float, soldiers: int, ink: str) -> str:
    """Where a band ends, its soldiers have fallen."""
    h = px(soldiers)
    return f'<rect x="{at:g}" y="{mid - h / 2 - 4:g}" width="3" height="{h + 8:g}" fill="{ink}"/>'


def slime(tx: float, foot: float, width: float) -> str:
    im = Image.open(ROOT / "public/assets/theme/chibi/slime-calm.webp").convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    h = width * im.height / im.width
    buf = io.BytesIO()
    im.resize((round(width * 3), round(h * 3)), Image.LANCZOS).save(buf, "WEBP", quality=86)
    return f'<image x="{tx:g}" y="{foot - h:g}" width="{width:g}" height="{h:.1f}" href="data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}"/>'


def chart(ink: str, soft: str, line: str) -> str:
    top = 176.0
    y_gate0 = top + px(gate - airships) / 2
    y_wait = top + px(gate - airships) + px(cohort) / 2
    y_lab_top = top + px(gate - airships) + px(cohort)
    y_lab = y_lab_top + px(revived) / 2
    y_col = top + px(column) / 2
    y_gate, y_east = 150, 70
    x0, xs, left_us = x(-39 + 8 / 24), x(SPLIT), x(11.33 / 24)
    x_gate = x(1)  # the whole of D+0
    x_in, x_out, x_up, x_east, x_third = (x(when[e]) for e in ("EVT-0207", "EVT-0219", "EVT-0220", "EVT-0341", "EVT-0540"))
    x_join = x(when["EVT-0525"])
    y_in, y_out = y_lab_top + px(inside) / 2, y_lab_top + px(inside) + px(outside) / 2
    o = []
    # bands, widest first
    o.append(band(f"M{x0} {y_col}H{xs + .5}", column))
    o.append(band(f"M{xs} {y_lab}H{x_in}", inside + outside))
    o.append(band(f"M{x_in} {y_out}H{x_out}", outside))
    o.append(f'<path d="M{xs - 2} {y_lab_top}H{left_us}M{xs - 2} {y_wait}h4" stroke="{RED}" stroke-width="2"/>')  # closes the hairline between two bands
    o.append(band(f"M{xs} {y_gate0}C{xs + 40} {y_gate0} {xs + 36} {y_gate} {xs + 78} {y_gate}H{x_gate}", gate - airships))
    o.append(band(f"M{xs} {y_wait}H{left_us}", cohort))
    y_air, y_east2 = y_wait - px(cohort - airships) / 2, y_wait + px(airships) / 2
    y_land = y_gate + px(gate - airships) / 2 + px(airships) / 2
    o.append(band(f"M{left_us - .5} {y_air}C{left_us + 13} {y_air} {x_gate - 14} {y_land} {x_gate} {y_land}", airships))
    y_low = y_east + px(east) / 2 + px(east_full - east) / 2
    o.append(band(f"M{left_us - .5} {y_east2}C{left_us + 120} {y_east2} {x_join - 110} {y_low} {x_join} {y_low}H{x_east}", east_full - east))
    o.append(band(f"M{x(when['EVT-0502'])} {y_east}H{x_east}", east))
    o.append(band(f"M{x_up} {y_lab}H{W - 14}", revived, GREEN, march=False))
    # the Third Strike
    y_from = 116
    o.append(band(f"M{x_third} {y_from}C{x_third + 2} {y_from - 20} {x(when['EVT-0546'])} 96 {x(when['EVT-0546'])} {y_east + 12}", third_east))
    o.append(band(f"M{x_third} {y_from}C{x_third + 2} {y_from + 40} {x(when['EVT-0547'])} 180 {x(when['EVT-0547'])} {y_lab_top - 6}", third - third_east))
    o.append(f'<circle cx="{x_third}" cy="{y_from}" r="4" fill="{RED}"/>')
    # ends
    o.append(over(x_gate, (y_gate - px(gate - airships) / 2 + y_land + px(airships) / 2) / 2, gate, ink))
    o.append(over(x_in, y_in, inside, ink))
    o.append(over(x_out, y_out, outside, ink))
    o.append(over(x_east, (y_east + y_low) / 2, east_full, ink))
    # words
    o.append(text(num(column), x0 + 16, y_col + 4, 44, ON_RED, "Bold"))
    o.append(text("berangkat bersama", x0 + 17, y_col + 28, 18, ON_RED))
    o.append(text(num(inside + outside), xs + 74, y_lab - 4, 44, ON_RED, "Bold"))
    o.append(text("ke Labirin dan ibu kota Tempest", xs + 75, y_lab + 20, 18, ON_RED))
    o.append(text("Tidak ada yang selamat.", xs + 75, y_lab + 42, 18, ON_RED))
    o.append(text(num(revived), x_up + 18, y_lab - 4, 44, ON_GREEN, "Bold"))
    o.append(text("dibangkitkan Rimuru", x_up + 19, y_lab + 20, 18, ON_GREEN))
    o.append(slime(x_up + 14, y_lab_top + 5, 62))
    o.append(text(f"{num(gate)} gugur", xs - 6, 102, 22, ink, "Bold"))
    o.append(text("Gerbang Utama Dwargon", xs - 6, 121, 16, soft))
    o.append(text(f"{num(east_full)} gugur", x_east, 32, 22, ink, "Bold", "end"))
    o.append(text("Gerbang Timur Dwargon", x_east, 52, 16, soft, anchor="end"))
    o.append(text(num(east), x(when["EVT-0502"]), 58, 16, soft))
    o.append(text(f"{num(third)} gugur", x_third + 18, 112, 22, ink, "Bold"))
    o.append(text("Third Strike", x_third + 18, 131, 16, soft))
    # time
    y_axis = 392
    o.append(f'<path d="M{x0} {y_axis}H{W - 14}" stroke="{line}"/>')
    for label, day in (("D-39", -39 + 8 / 24), ("D-24", -24 + 8 / 24), ("D-11", when["EVT-0502"]), ("D-3", SPLIT), ("D+0", 0.5), ("D+7", when["EVT-0525"]), ("D+9", when["EVT-0207"]), ("D+11", when["EVT-0220"]), ("D+15", when["EVT-0341"])):
        o.append(f'<path d="M{x(day)} {y_axis}v6" stroke="{soft}"/>')
        o.append(text(label, x(day) if day > -39 else x0, y_axis + 24, 16, soft, anchor="middle" if day > -38 else "start"))
    o.append(text("Tebal pita adalah jumlah prajurit. Sebelum D-3, satu hari digambar lima kali lebih sempit.", x0, y_axis + 48, 15, soft))
    style = ".m{stroke-dasharray:2 10;animation:m 1.1s linear infinite}@keyframes m{to{stroke-dashoffset:-12}}@media (prefers-reduced-motion:reduce){.m{animation:none}}"
    title = f"{num(total)} prajurit Kekaisaran gugur, {num(revived)} dibangkitkan"
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img"><title>{title}</title><style>{style}</style>{"".join(o)}</svg>\n'


def button(label: str, fill: str, ink: str, edge: str) -> str:
    """A link that looks like the atlas's own buttons: 3px corners, one line."""
    font = FONTS["Medium"]
    width = round(sum(font.getGlyphSet()[font.getBestCmap()[ord(c)]].width for c in label) * 19 / font["head"].unitsPerEm) + 44
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="44" viewBox="0 0 {width} 44" role="img"><title>{label}</title><rect x=".75" y=".75" width="{width - 1.5}" height="42.5" rx="3" fill="{fill}" stroke="{edge}" stroke-width="1.5"/>{text(label, width / 2, 28.5, 19, ink, anchor="middle")}</svg>\n'


out = ROOT / "assets" / "readme" / "chart"
out.mkdir(parents=True, exist_ok=True)
for name, colors in {"light": ("#1f2328", "#59636e", "#d1d9e0"), "dark": ("#f0f6fc", "#9198a1", "#3d444d")}.items():
    svg = chart(*colors)
    (out / f"army-{name}.svg").write_text(svg, encoding="utf8", newline="\n")
    print(f"army-{name}.svg {len(svg) / 1000:.0f} kB")

for name, svg in {
    "open": button("Buka atlas", "#d4ab57", "#14110a", "#d4ab57"),
    "tour-light": button("Ikuti tur", "none", "#1f2328", "#818b98"),
    "tour-dark": button("Ikuti tur", "none", "#f0f6fc", "#656c76"),
}.items():
    (out / f"button-{name}.svg").write_text(svg, encoding="utf8", newline="\n")
