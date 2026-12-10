"""v2.45.1 Simrah's portrait assets, from the original portrait (brand/companion-portrait.jpg).

The whole head sits centred in a circle (no part of the hijab cut off). Usage:
  python3 tools/make-portrait-icons.py [path/to/learn-with-simrah-apps]
"""
import sys, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "public/brand/companion-portrait.jpg")
NAVY, RING = (11, 42, 69), (201, 162, 39)  # brand navy, gold ring

src = Image.open(SRC).convert("RGB")
BG = src.getpixel((5, 5))
CX, CY, SIDE = 228, 252, 410  # v2.45.2 enlarged: the face fills the frame, the top of the hijab just inside it

def square(px):
    c = Image.new("RGB", (SIDE, SIDE), BG)
    c.paste(src, (SIDE // 2 - CX, SIDE // 2 - CY))
    return c.resize((px, px), Image.LANCZOS)

def circle(px, ring=0.0, ring_color=RING):
    """A round portrait on transparency, with an optional ring (fraction of the size)."""
    big = px * 4
    out = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    r = int(big * ring)
    if r: d.ellipse((0, 0, big - 1, big - 1), fill=ring_color + (255,))
    face = square(big - 2 * r)
    m = Image.new("L", face.size, 0); ImageDraw.Draw(m).ellipse((0, 0, face.size[0] - 1, face.size[1] - 1), fill=255)
    out.paste(face, (r, r), m)
    return out.resize((px, px), Image.LANCZOS)

def on_tile(px, scale, bg=NAVY, ring=0.035, opaque=True):
    """The round portrait centred on a solid tile (app icons; scale = share of the tile the circle fills)."""
    tile = Image.new("RGBA", (px, px), bg + (255,))
    c = circle(int(px * scale), ring)
    tile.alpha_composite(c, ((px - c.size[0]) // 2, (px - c.size[1]) // 2))
    return tile.convert("RGB") if opaque else tile

def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith(".jpg"): img.convert("RGB").save(path, quality=90)
    else: img.save(path)
    print("wrote", os.path.relpath(path, ROOT) if path.startswith(ROOT) else path, img.size)

P = lambda *a: os.path.join(ROOT, "public", *a)
for n in (128, 256, 512): save(square(n), P("brand", f"companion-{n}.jpg"))
save(circle(128, 0.04), P("brand", "favicon.png"))
save(circle(512, 0.035), P("brand", "portrait-circle-512.png"))
save(circle(160, 0.04), P("brand", "portrait-circle-160.png"))
save(on_tile(192, 0.92), P("icons", "icon-192.png"))
save(on_tile(512, 0.92), P("icons", "icon-512.png"))
save(on_tile(180, 0.90), P("icons", "apple-touch-icon.png"))
save(on_tile(512, 0.78), P("icons", "maskable-512.png"))  # inside the 80% safe zone

apps = sys.argv[1] if len(sys.argv) > 1 else None
if apps and os.path.isdir(apps):
    A = lambda *a: os.path.join(apps, *a)
    for d, n in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
        save(on_tile(n, 0.92), A("android/app/src/main/res", f"mipmap-{d}", "ic_launcher.png"))
        save(on_tile(n, 0.78), A("android/app/src/main/res", f"mipmap-{d}", "ic_maskable.png"))
    save(on_tile(512, 0.92), A("android/store_icon.png"))
    save(on_tile(512, 0.92), A("store-assets/google-play-icon-512.png"))
    save(on_tile(1024, 0.90), A("store-assets/app-store-icon-1024.png"))
    save(on_tile(1024, 0.90), A("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"))
