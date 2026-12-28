"""Draws Simrah for Android's launcher icons from public/brand/companion-portrait.jpg.  python3 tools/android-icon.py
An adaptive icon is 108dp and the phone shows about the middle 72dp, as a circle or a rounded square. The whole head
has to sit inside that, and the veil has to run past the edges, so no shape cuts her face or shows the picture's border."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "mobile/android/app/src/main/res"
SRC = Image.open(ROOT / "public/brand/companion-portrait.jpg").convert("RGB")
CREAM, GOLD = SRC.getpixel((4, 4)), (201, 162, 39)
SCALE, FACE_X, HOOD_TOP = 0.165, 229, 41  # dp per source pixel; the middle of the face and the top of the veil in the source

def canvas(px):
    """The full 108dp square: face centred, the top of the veil 22.5dp down, the veil running off the bottom."""
    k = px / 108
    im = Image.new("RGB", (px, px), CREAM)
    w, h = round(SRC.width * SCALE * k), round(SRC.height * SCALE * k)
    im.paste(SRC.resize((w, h), Image.LANCZOS), (round(54 * k - FACE_X * SCALE * k), round(22.5 * k - HOOD_TOP * SCALE * k)))
    return im

def round_icon(px, size=2048):
    """For Android 7: the same view as a circle with the gold ring."""
    full = canvas(size * 108 // 72)
    m = (full.width - size) // 2
    view = full.crop((m, m, m + size, m + size)).convert("RGBA")
    ImageDraw.Draw(view).ellipse((0, 0, size - 1, size - 1), outline=GOLD, width=size // 24)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    view.putalpha(mask)
    return view.resize((px, px), Image.LANCZOS)

for name, k in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
    canvas(round(108 * k)).save(RES / f"mipmap-{name}/ic_maskable.png", optimize=True)
    round_icon(round(48 * k)).save(RES / f"mipmap-{name}/ic_launcher.png", optimize=True)
