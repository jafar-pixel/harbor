"""Generates the iPad and Apple TV icons and Top Shelf images from the website's brand files.

Run from apple/:  python3 scripts/make-icons.py   (needs Pillow)

Style matches the website background (app/globals.css): deep navy, a blue glow from the top
left, a soft orange glow low. Apple TV icons are two layers (background + logo) so tvOS can
give them the parallax tilt when focused.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT.parent / 'public' / 'brand' / 'jl-media-vision'
OUT = ROOT / 'assets'
NAVY = (11, 18, 32)
BLUE = (59, 123, 255)
ORANGE = (255, 122, 46)


def glow(size, centre, radius, colour, strength):
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse(
        [centre[0] - radius, centre[1] - radius, centre[0] + radius, centre[1] + radius],
        fill=colour + (int(255 * strength),))
    return layer.filter(ImageFilter.GaussianBlur(radius * 0.45))


def background(w, h):
    img = Image.new('RGBA', (w, h), NAVY + (255,))
    # Sized from the short edge, so very wide banners don't wash out where the glows overlap.
    r = min(w, h)
    img.alpha_composite(glow((w, h), (0, 0), int(r * 0.95), BLUE, 0.55))
    img.alpha_composite(glow((w, h), (int(w * 0.15), h), int(r * 0.75), ORANGE, 0.25))
    return img


def fitted(logo, w, h, fraction):
    """The logo scaled to `fraction` of the canvas width (or height, if that binds), centred."""
    box = logo.crop(logo.getbbox())
    scale = min(w * fraction / box.width, h * fraction / box.height)
    box = box.resize((max(1, int(box.width * scale)), max(1, int(box.height * scale))), Image.LANCZOS)
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    layer.alpha_composite(box, ((w - box.width) // 2, (h - box.height) // 2))
    return layer


def save(img, name, opaque):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    (img.convert('RGB') if opaque else img).save(path, 'PNG')
    return path


def main():
    mark = Image.open(BRAND / 'jl-mark.png').convert('RGBA')
    wordmark = Image.open(BRAND / 'jl-wordmark-white.webp').convert('RGBA')

    # iPad / App Store icon: opaque 1024x1024 (Apple rejects transparency).
    icon = background(1024, 1024)
    icon.alpha_composite(fitted(mark, 1024, 1024, 0.72))
    save(icon, 'icon.png', opaque=True)

    # Apple TV app icon layers at each required size.
    for name, (w, h) in {'small': (400, 240), 'small@2x': (800, 480), 'large': (1280, 768)}.items():
        save(background(w, h), f'tv/icon-{name}-back.png', opaque=True)
        save(fitted(wordmark, w, h, 0.72), f'tv/icon-{name}-front.png', opaque=False)

    # Top Shelf: the banner shown above the app row when the app is focused on the Home screen.
    for name, (w, h) in {'topshelf': (1920, 720), 'topshelf@2x': (3840, 1440),
                         'topshelf-wide': (2320, 720), 'topshelf-wide@2x': (4640, 1440)}.items():
        shelf = background(w, h)
        shelf.alpha_composite(fitted(wordmark, w, h, 0.42))
        save(shelf, f'tv/{name}.png', opaque=True)

    print('Wrote', ', '.join(sorted(str(p.relative_to(ROOT)) for p in OUT.rglob('*.png'))))


if __name__ == '__main__':
    main()
