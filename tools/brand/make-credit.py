"""The Haidar IT Solutions pictures Simrah uses, made from the two originals.
   python3 -I tools/brand/make-credit.py BADGE.webp LOGO_WIDE.webp public/brand
   haidar-badge-<w>        the badge, w pixels wide, trimmed to its own edge
   haidar-logo-wide        the logo on a clear background, for white pages
   haidar-logo-tab         the same logo on a white tab, for dark pages, bands and slides"""
import sys
from PIL import Image, ImageDraw
badge, logo, out = sys.argv[1:4]
b = Image.open(badge).convert("RGBA"); b = b.crop(b.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
for w in (128, 256, 512):
    s = b.resize((w, round(w * b.height / b.width)), Image.LANCZOS)
    s.save(f"{out}/haidar-badge-{w}.webp", quality=88, method=6)
    if w < 512: s.save(f"{out}/haidar-badge-{w}.png")
    print("badge", s.size)
l = Image.open(logo).convert("RGBA")
l.save(f"{out}/haidar-logo-wide.png"); l.save(f"{out}/haidar-logo-wide.webp", quality=90, method=6)
px, py = 44, 30; W, H = l.width + 2 * px, l.height + 2 * py
tab = Image.new("RGBA", (W * 2, H * 2), (255, 255, 255, 0)); ImageDraw.Draw(tab).rounded_rectangle((0, 0, W * 2 - 1, H * 2 - 1), 56, fill=(255, 255, 255, 255))
tab = tab.resize((W, H), Image.LANCZOS); tab.alpha_composite(l, (px, py)); tab.save(f"{out}/haidar-logo-tab.png"); print("logo", l.size, "tab", tab.size)
