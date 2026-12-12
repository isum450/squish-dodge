"""Generate PNG branding from the OD badge and CC0 sprites (Python 3 + Pillow)."""
from pathlib import Path
from xml.etree import ElementTree

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
ASSETS = PUBLIC / 'assets/pixel-adventure'
NEAREST = Image.Resampling.NEAREST
NAVY, MINT = '#0f1226', '#4ef58e'

def sprite(name, fw, fh):
    frame = Image.open(ASSETS / name).convert('RGBA').crop((0, 0, fw, fh))
    return frame.crop(frame.getchannel('A').getbbox())

def pixel_text(canvas, text, xy, scale, color):
    font = ImageFont.load_default(size=12)
    box = font.getbbox(text)
    mask = Image.new('L', (box[2]-box[0]+2, box[3]-box[1]+2))
    ImageDraw.Draw(mask).text((1-box[0], 1-box[1]), text, font=font, fill=255, stroke_width=0)
    mask = mask.point(lambda p: 255 if p >= 100 else 0).resize((mask.width*scale, mask.height*scale), NEAREST)
    ink = Image.new('RGBA', mask.size, color)
    canvas.alpha_composite(Image.composite(ink, Image.new('RGBA', mask.size), mask), xy)

def generate_icons():
    svg = ElementTree.parse(PUBLIC / 'ocdol-badge.svg').getroot()
    badge = Image.new('RGBA', (24, 24))
    draw = ImageDraw.Draw(badge)
    for rect in svg.findall('{http://www.w3.org/2000/svg}rect'):
        x = int(rect.attrib['x'])
        y = int(rect.attrib['y'])
        width = int(rect.attrib['width'])
        height = int(rect.attrib['height'])
        draw.rectangle((x, y, x + width - 1, y + height - 1), fill=rect.attrib['fill'])
    badge = badge.crop(badge.getbbox())

    for name, size, scale, background in (
        ('favicon.png', 64, 3, (0, 0, 0, 0)),
        ('apple-touch-icon.png', 180, 6, '#ffc800'),
    ):
        icon = Image.new('RGBA', (size, size), background)
        enlarged = badge.resize((badge.width * scale, badge.height * scale), NEAREST)
        icon.alpha_composite(enlarged, ((size - enlarged.width) // 2, (size - enlarged.height) // 2))
        if name == 'apple-touch-icon.png':
            icon = icon.convert('RGB')
        icon.save(PUBLIC / name, optimize=True)


def main():
    generate_icons()

    frog = sprite('frog-idle.png', 32, 32)
    card = Image.new('RGBA', (1200, 630), NAVY)
    bg = Image.open(ASSETS / 'bg.png').convert('RGBA').resize((128, 128), NEAREST)
    for x in range(0, 1200, 128):
        for y in range(0, 630, 128):
            card.alpha_composite(bg, (x, y))
    card.alpha_composite(Image.new('RGBA', card.size, (12, 16, 36, 205)))
    draw = ImageDraw.Draw(card)
    draw.rectangle((28, 28, 1171, 601), outline=MINT, width=3)
    draw.rectangle((50, 108, 678, 502), fill='#0c1123')
    pixel_text(card, 'POCKET ARCADE  /  NO. 001', (70, 64), 2, '#b4c4dd')
    pixel_text(card, 'SQUISH', (76, 151), 8, MINT)
    pixel_text(card, 'DODGE', (76, 264), 8, '#e9edff')
    pixel_text(card, 'SQUASH. STRETCH. SURVIVE.', (76, 414), 3, '#d0ddf5')
    pixel_text(card, 'HOLD TO TRANSFORM', (76, 465), 2, '#8da4bd')

    terrain = Image.open(ASSETS / 'terrain.png').convert('RGBA')
    for y in range(526, 630, 32):
        tile = terrain.crop((112, 0 if y == 526 else 16, 128, 16 if y == 526 else 32)).resize((32, 32), NEAREST)
        for x in range(0, 1200, 32):
            card.alpha_composite(tile, (x, y))
    # All sprite art uses nearest-neighbor scaling and the same alpha crops as the game.
    card.alpha_composite(frog.resize((115, 120), NEAREST), (846, 406))
    card.alpha_composite(sprite('rock-head.png', 42, 42).resize((88, 88), NEAREST), (754, 133))
    card.alpha_composite(sprite('spike-head.png', 54, 52).resize((104, 104), NEAREST), (1020, 228))
    draw = ImageDraw.Draw(card)
    for x in range(730, 1140, 18):
        draw.line((x, 443, x+8, 443), fill='#ff3b9a', width=2)
    card.alpha_composite(sprite('saw.png', 38, 38).resize((66, 66), NEAREST), (1030, 410))
    card.convert('RGB').save(PUBLIC / 'og-card.png', optimize=True)
    for name in ('favicon.png', 'apple-touch-icon.png', 'og-card.png'):
        p = PUBLIC / name
        print(name, Image.open(p).size, p.stat().st_size, 'bytes')

if __name__ == '__main__':
    main()
