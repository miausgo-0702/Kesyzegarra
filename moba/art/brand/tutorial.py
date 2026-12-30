#!/usr/bin/env python3
"""Pictures of the in-game introduction, from the game's own art.

tutorial-art/ holds a match screenshot and the figures that
`blender -b -P tutorial_cast.py -- MODEL.glb OUT.png YAW WIDTH HEIGHT` renders.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "client/assets"
ART = Path(__file__).with_name("tutorial-art")
OUT = ASSETS / "tutorial"
SIZE = (960, 720)
GOLD = (240, 200, 110)
BLUE, RED = (70, 170, 255), (255, 85, 70)


def font(size):
    return ImageFont.truetype(str(ASSETS / "ui/verdant/fonts/BarlowCondensed-Bold.ttf"), size)


def cover(image, size=SIZE, at=(0.5, 0.5)):
    scale = max(size[0] / image.width, size[1] / image.height)
    image = image.convert("RGB").resize(
        (round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    left = round((image.width - size[0]) * at[0])
    top = round((image.height - size[1]) * at[1])
    return image.crop((left, top, left + size[0], top + size[1]))


def save(image, name):
    image.save(OUT / f"{name}.jpg", quality=86, optimize=True, progressive=False)


def dot(draw, at, text, fill, radius=30):
    x, y = at
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=fill,
                 outline=(255, 255, 255), width=4)
    draw.text((x, y), text, font=font(round(radius * 1.3)), fill=(12, 20, 32), anchor="mm")


def welcome():
    save(cover(Image.open(Path(__file__).with_name("emblem.jpg"))), "welcome")


def battlefield():
    source = Image.open(ASSETS / "battlefield/minimap.webp").convert("RGB")
    side = SIZE[1]
    board = source.resize((side, side), Image.LANCZOS)
    picture = cover(source).filter(ImageFilter.GaussianBlur(24)).point(lambda v: v * 0.35)
    draw = ImageDraw.Draw(board, "RGBA")
    s = side / 512
    for lane in ([(32, 350), (30, 84), (74, 32), (350, 24)], [(128, 384), (384, 128)],
                 [(162, 489), (438, 482), (482, 436), (489, 162)]):
        points = [(x * s, y * s) for x, y in lane]
        draw.line(points, fill=(255, 226, 150, 210), width=9, joint="curve")
        for x, y in points[1:-1]:
            draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill=(255, 226, 150, 210))
    for at, colour in (((56, 456), BLUE), ((456, 56), RED)):
        x, y = at[0] * s, at[1] * s
        draw.ellipse((x - 44, y - 44, x + 44, y + 44), fill=colour + (235,),
                     outline=(255, 255, 255), width=5)
        draw.polygon([(x - 22, y + 20), (x - 22, y - 8), (x, y - 26), (x + 22, y - 8),
                      (x + 22, y + 20)], fill=(255, 255, 255))
    picture.paste(board, ((SIZE[0] - side) // 2, 0))
    save(picture, "map")


def champions():
    picture = Image.new("RGB", SIZE, (10, 18, 28))
    heroes = ("warrior", "mage", "ranger", "healer", "warden")
    width = SIZE[0] / len(heroes)
    for index, hero in enumerate(heroes):
        left, right = round(index * width), round((index + 1) * width)
        face = Image.open(ASSETS / f"avatars/set01-{hero}.jpg")
        picture.paste(cover(face, (right - left - 4, SIZE[1])), (left + 2, 0))
    save(picture, "champions")


def match():
    return Image.open(ART / "match.png").convert("RGB")


def backdrop(at, zoom=2.0, dim=0.6):
    """A soft piece of the battlefield behind cut-out figures."""
    image = match()
    w, h = image.height * 4 / 3 / zoom, image.height / zoom
    x, y = at[0] * image.width, at[1] * image.height
    image = cover(image.crop((round(x), round(y), round(x + w), round(y + h))))
    return image.filter(ImageFilter.GaussianBlur(7)).point(lambda v: v * dim)


def stand(picture, name, height, centre, foot):
    figure = Image.open(ART / f"{name}.png")
    figure = figure.crop(figure.getbbox())
    figure = figure.resize((round(figure.width * height / figure.height), height), Image.LANCZOS)
    shade = Image.new("RGBA", picture.size)
    half = figure.width // 2
    ImageDraw.Draw(shade).ellipse((centre - half, foot - 26, centre + half, foot + 22), fill=(0, 0, 0, 150))
    shade = shade.filter(ImageFilter.GaussianBlur(14))
    picture.paste(shade, (0, 0), shade)
    picture.paste(figure, (centre - half, foot - height), figure)


def lane():
    picture = backdrop((0.43, 0.52), 3.0)
    stand(picture, "cannon-red", 330, 700, 330)
    stand(picture, "mage-blue", 350, 170, 440)
    stand(picture, "knight-red", 430, 740, 660)
    stand(picture, "knight-blue", 430, 330, 680)
    save(picture, "lane")


def bosses():
    picture = backdrop((0.43, 0.52), 3.0, 0.5)
    stand(picture, "dragon", 420, 650, 440)
    stand(picture, "golem", 520, 290, 690)
    save(picture, "bosses")


def grow():
    """The real shop row and skill buttons, enlarged."""
    image = match()
    picture = backdrop((0.43, 0.52), 3.0, 0.4)
    for box, width, at in (((52, 196, 244, 254), 760, (100, 60)), ((896, 266, 1204, 560), 400, (500, 310)),
                           ((444, 490, 516, 562), 250, (120, 395))):
        part = image.crop(box)
        part = part.resize((width, round(part.height * width / part.width)), Image.LANCZOS)
        mask = Image.new("L", part.size)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, part.width - 1, part.height - 1), 28, fill=255)
        picture.paste(part, at, mask)
        ImageDraw.Draw(picture).rounded_rectangle(
            (at[0], at[1], at[0] + part.width - 1, at[1] + part.height - 1), 28, outline=GOLD, width=4)
    save(picture, "grow")


def controls():
    """The whole screen, letterboxed, with numbers that the page's text explains."""
    image = match()
    height = round(SIZE[0] * image.height / image.width)
    picture = cover(image).filter(ImageFilter.GaussianBlur(26)).point(lambda v: v * 0.35)
    top = (SIZE[1] - height) // 2
    picture.paste(image.resize((SIZE[0], height), Image.LANCZOS), (0, top))
    draw = ImageDraw.Draw(picture)
    for number, (x, y) in MARKS.items():
        dot(draw, (x * SIZE[0], top + y * height), str(number), GOLD, 25)
    save(picture, "controls")


# Fractions of the screenshot, beside each control.
MARKS = {1: (0.19, 0.62), 2: (0.93, 0.70), 3: (0.735, 0.60), 4: (0.60, 0.80), 5: (0.23, 0.10)}

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for page in (welcome, battlefield, lane, champions, controls, grow, bosses):
        page()
