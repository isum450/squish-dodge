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


def generate_tetro_beat_card():
    cyan, gold, purple, orange = '#38e8ff', '#ffd84d', '#c76bff', '#ff8b3d'
    dark = '#0b0618'
    card = Image.new('RGBA', (1200, 630), '#140b2e')
    draw = ImageDraw.Draw(card)
    for y in range(0, 630, 32):
        for x in range(y // 32 % 2 * 32, 1200, 64):
            draw.rectangle((x, y, x + 31, y + 31), fill='#1b1140')
    draw.rectangle((28, 28, 1171, 601), outline=cyan, width=3)
    draw.rectangle((50, 108, 627, 502), fill=dark)
    pixel_text(card, 'POCKET ARCADE  /  NO. 002', (70, 64), 2, '#c9bff0')
    pixel_text(card, 'TETRO', (76, 137), 11, cyan)
    pixel_text(card, 'BEAT', (76, 258), 11, '#ffffff')
    pixel_text(card, 'MATCH SHAPE. HIT THE BEAT.', (76, 414), 3, gold)
    pixel_text(card, '4-LANE RHYTHM MATRIX', (76, 465), 2, '#c9bff0')

    def tile(x, y, size, color):
        edge = size - 2
        bevel = size // 5
        draw.rectangle((x, y, x + edge, y + edge), fill=color)
        draw.rectangle((x, y, x + edge, y + bevel - 1), fill='#ffffff')
        draw.rectangle((x, y + edge - bevel, x + edge, y + edge), fill='#432768')

    notes = [
        (cyan, 398, ['1111']),
        (gold, 274, ['11', '11']),
        (purple, 190, ['010', '111']),
        (orange, 106, ['100', '111']),
    ]
    for lane, (color, top, rows) in enumerate(notes):
        x = 646 + lane * 90
        draw.rectangle((x, 78, x + 87, 545), fill=dark, outline='#493678', width=2)
        for y in range(100, 480, 42):
            draw.rectangle((x + 2, y, x + 85, y + 1), fill='#211543')
        for offset in (0, 12, 24):
            draw.rectangle((x + 41, top - 10 - offset, x + 46, top - 5 - offset), fill=color)
        for r, row in enumerate(rows):
            for c, cell in enumerate(row):
                if cell == '1':
                    tile(x + 45 - len(row) * 10 + c * 20, top + r * 20, 20, color)
        for c in range(4):
            draw.rectangle((x + 5 + c * 20, 471, x + 23 + c * 20, 489), outline=cyan, width=2)
        pixel_text(card, str(lane + 1), (x + 35, 503), 2, '#c9bff0')
    draw.rectangle((640, 492, 1010, 499), fill=cyan)
    draw.rectangle((640, 494, 1010, 496), fill='#ffffff')

    pixel_text(card, 'x2', (1030, 234), 5, gold)
    draw.rectangle((1022, 353, 1145, 545), fill=dark, outline=purple, width=2)
    stack = ['.......3..', '11....333.', '11222...44', '442.211.44',
             '4444411111', '3344411222', '3334411222', '1111333444']
    for r, row in enumerate(stack):
        for c, cell in enumerate(row):
            if cell != '.':
                tile(1025 + c * 12, 448 + r * 12, 12, notes[int(cell) - 1][0])
    for half, color in [(10, '#2773a9'), (7, cyan), (3, '#ffffff')]:
        draw.rectangle((1014, 501 - half, 1153, 501 + half), fill=color)
    card.convert('RGB').save(PUBLIC / 'tetro-beat-card.png', optimize=True)


def main():
    generate_tetro_beat_card()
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
    for name in ('favicon.png', 'apple-touch-icon.png', 'og-card.png', 'tetro-beat-card.png'):
        p = PUBLIC / name
        print(name, Image.open(p).size, p.stat().st_size, 'bytes')

if __name__ == '__main__':
    main()
