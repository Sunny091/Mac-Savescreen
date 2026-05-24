#!/usr/bin/env python3
from PIL import Image, ImageDraw


SPRITE_W = 96
SPRITE_H = 128
FRAMES = 4

PEOPLE = [
    ("warrior",  "#7b4324", "#f4bf82", "#c84b36", "#f8d36d", "#42314d", "sword"),
    ("mage",     "#684a9b", "#f2bd8a", "#5f63c8", "#f3d67a", "#3b3462", "staff"),
    ("archer",   "#c77628", "#f2c28e", "#4e9a58", "#f4cf65", "#31543d", "bow"),
    ("thief",    "#2f3348", "#dfaa78", "#4d4a69", "#d9668f", "#2c2738", "scarf"),
    ("pirate",   "#5b3825", "#eeb47a", "#315d8f", "#f4d06e", "#252c49", "cap"),
    ("knight",   "#e8d5a4", "#f1bd86", "#6f8aa6", "#f6e7ae", "#3f5067", "shield"),
    ("priest",   "#efcf76", "#f5c493", "#f0f0df", "#82aeea", "#62758d", "book"),
    ("merchant", "#6d3f23", "#efb582", "#c07838", "#f7dc8a", "#594230", "bag"),
    ("traveler", "#3b302d", "#f1b884", "#78a0c6", "#ffe09c", "#3d4b62", "satchel"),
    ("bard",     "#a9573b", "#f1bd82", "#bb5f9f", "#f6d880", "#47365f", "lute"),
]


def rect(draw, x, y, w, h, color):
    draw.rectangle((x, y, x + w - 1, y + h - 1), fill=color)


def draw_character(draw, ox, oy, spec, frame):
    _, hair, skin, coat, trim, pants, accessory = spec
    outline = "#202033"
    dark = "#151624"
    blush = "#e9968d"
    step = [0, 3, 0, -3][frame]
    arm = [-3, 2, 3, -2][frame]
    bounce = [0, -2, 0, -1][frame]
    x = ox + 48
    y = oy + 118 + bounce

    rect(draw, x - 24, y - 5, 48, 5, (0, 0, 0, 72))

    # Legs and boots
    rect(draw, x - 16 - step, y - 30, 10, 30, outline)
    rect(draw, x - 13 - step, y - 27, 5, 24, pants)
    rect(draw, x - 17 - step, y - 4, 16, 6, dark)
    rect(draw, x + 6 + step, y - 30, 10, 30, outline)
    rect(draw, x + 8 + step, y - 27, 5, 24, pants)
    rect(draw, x + 2 + step, y - 4, 16, 6, dark)

    # Body
    rect(draw, x - 23, y - 66, 46, 40, outline)
    rect(draw, x - 18, y - 61, 36, 31, coat)
    rect(draw, x - 16, y - 61, 32, 8, trim)
    rect(draw, x - 4, y - 61, 8, 31, (255, 255, 255, 56))
    rect(draw, x - 16, y - 36, 32, 7, "#31243b")
    rect(draw, x - 3, y - 37, 7, 8, trim)

    # Arms
    rect(draw, x - 31, y - 61 + arm, 13, 30, outline)
    rect(draw, x - 28, y - 56 + arm, 7, 20, coat)
    rect(draw, x - 30, y - 35 + arm, 10, 8, skin)
    rect(draw, x + 18, y - 61 - arm, 13, 30, outline)
    rect(draw, x + 21, y - 56 - arm, 7, 20, coat)
    rect(draw, x + 20, y - 35 - arm, 10, 8, skin)

    # Accessory behind/side
    if accessory == "sword":
        rect(draw, x + 22, y - 86, 6, 59, outline)
        rect(draw, x + 24, y - 84, 2, 47, "#e4eef2")
        rect(draw, x + 17, y - 45, 17, 5, trim)
    elif accessory == "staff":
        rect(draw, x + 22, y - 96, 7, 78, outline)
        rect(draw, x + 24, y - 93, 3, 72, "#8a5a31")
        rect(draw, x + 15, y - 108, 22, 22, outline)
        rect(draw, x + 20, y - 103, 12, 12, "#8be6ff")
        rect(draw, x + 23, y - 100, 6, 6, "#f6fbff")
    elif accessory == "bow":
        rect(draw, x + 25, y - 88, 5, 57, outline)
        rect(draw, x + 30, y - 82, 5, 14, "#b87935")
        rect(draw, x + 30, y - 49, 5, 14, "#b87935")
        rect(draw, x + 38, y - 78, 2, 39, "#f4e2a0")
    elif accessory == "shield":
        rect(draw, x + 20, y - 60, 22, 30, outline)
        rect(draw, x + 25, y - 55, 13, 20, "#b6c7d6")
        rect(draw, x + 28, y - 50, 7, 5, trim)
    elif accessory in ("bag", "satchel"):
        rect(draw, x + 20, y - 45, 23, 23, outline)
        rect(draw, x + 25, y - 41, 14, 14, "#9b5a2d")
        rect(draw, x + 28, y - 47, 9, 5, "#e1b46a")
    elif accessory == "book":
        rect(draw, x + 18, y - 58, 24, 20, outline)
        rect(draw, x + 23, y - 53, 14, 11, "#78aee8")
        rect(draw, x + 30, y - 53, 3, 11, "#f1ecda")
    elif accessory == "lute":
        rect(draw, x + 20, y - 58, 25, 30, outline)
        rect(draw, x + 25, y - 52, 14, 18, "#c47b3d")
        rect(draw, x + 38, y - 74 + step, 5, 26, "#6a3b23")

    # Head and hair
    rect(draw, x - 22, y - 104, 44, 42, outline)
    rect(draw, x - 17, y - 99, 34, 33, skin)
    rect(draw, x - 14, y - 102, 28, 6, skin)
    rect(draw, x - 20, y - 88, 5, 15, skin)
    rect(draw, x + 16, y - 88, 5, 15, skin)
    rect(draw, x - 11, y - 86, 5, 5, "#2d2130")
    rect(draw, x + 7, y - 86, 5, 5, "#2d2130")
    rect(draw, x - 17, y - 78, 4, 3, blush)
    rect(draw, x + 14, y - 78, 4, 3, blush)
    rect(draw, x - 5, y - 75, 11, 3, "#a65c57")
    rect(draw, x - 18, y - 106, 35, 13, hair)
    rect(draw, x - 23, y - 98, 11, 26, hair)
    rect(draw, x + 13, y - 100, 12, 24, hair)
    rect(draw, x - 5, y - 114, 23, 12, hair)
    rect(draw, x - 11, y - 108, 8, 5, "#f5dfa9")

    if accessory == "cap":
        rect(draw, x - 23, y - 115, 46, 12, outline)
        rect(draw, x - 17, y - 119, 31, 10, coat)
        rect(draw, x + 8, y - 112, 21, 5, trim)
    elif accessory == "scarf":
        rect(draw, x - 21, y - 66, 44, 10, "#d9668f")
        rect(draw, x + 20, y - 62 + step, 20, 7, "#d9668f")

    # Highlights
    rect(draw, x - 10, y - 94, 5, 3, "#ffe4b3")
    rect(draw, x + 3, y - 100, 5, 3, "#ffe4b3")
    rect(draw, x - 13, y - 58, 6, 4, "#ffffff40")


def make_spritesheet():
    image = Image.new("RGBA", (SPRITE_W * FRAMES, SPRITE_H * len(PEOPLE)), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image, "RGBA")
    for row, spec in enumerate(PEOPLE):
        for frame in range(FRAMES):
            draw_character(draw, frame * SPRITE_W, row * SPRITE_H, spec, frame)
    image.save("assets/original_spritesheet.png")


def tile_base(draw, ox, oy, base="#bd7249"):
    rect(draw, ox + 3, oy + 2, 122, 12, "#2a3348")
    rect(draw, ox + 5, oy, 118, 11, "#76d46b")
    rect(draw, ox + 8, oy + 4, 112, 4, "#c6f181")
    rect(draw, ox + 4, oy + 14, 120, 110, base)
    rect(draw, ox + 8, oy + 23, 112, 18, "#cf8350")
    for i in range(26):
        x = ox + 12 + (i * 19) % 104
        y = oy + 25 + (i * 31) % 88
        color = ["#e0a35e", "#84524d", "#ca8355", "#6e5147"][i % 4]
        rect(draw, x, y, 4 + (i % 3), 3, color)
    for x in range(15, 118, 18):
        rect(draw, ox + x, oy + 13, 4, 20 + x % 13, "#2d7650")
        rect(draw, ox + x + 4, oy + 16, 3, 13, "#88d470")


def leaf_tile(draw, ox, oy, dark, mid, light):
    rect(draw, ox + 3, oy + 19, 116, 72, "#22384a")
    rect(draw, ox + 14, oy + 11, 82, 80, dark)
    rect(draw, ox + 33, oy + 1, 60, 43, dark)
    rect(draw, ox + 62, oy + 22, 54, 58, dark)
    rect(draw, ox + 23, oy + 22, 78, 58, mid)
    rect(draw, ox + 42, oy + 13, 42, 31, mid)
    rect(draw, ox + 74, oy + 35, 28, 32, mid)
    for i in range(18):
        x = ox + 22 + (i * 29) % 76
        y = oy + 18 + (i * 17) % 52
        rect(draw, x, y, 10, 7, light if i % 4 else "#d9f08d")


def make_tilemap():
    tile = 128
    image = Image.new("RGBA", (tile * 8, tile * 4), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image, "RGBA")

    tile_base(draw, 0, 0)
    tile_base(draw, tile, 0, "#a35f43")
    rect(draw, tile * 2 + 4, 6, 120, 116, "#a26243")
    for i in range(32):
        rect(draw, tile * 2 + 8 + (i * 23) % 110, 13 + (i * 37) % 99, 8, 4, "#d9a167")
    rect(draw, tile * 3 + 4, 42, 120, 28, "#2b3349")
    rect(draw, tile * 3 + 9, 36, 110, 27, "#95613c")
    rect(draw, tile * 3 + 15, 43, 98, 7, "#e2ae60")
    for x in range(15, 118, 18):
        rect(draw, tile * 3 + x, 60, 8, 63, "#5c3b2c")

    leaf_tile(draw, tile * 4, 0, "#185544", "#2aa56b", "#5cd48e")
    leaf_tile(draw, tile * 5, 0, "#245b63", "#2d9d8f", "#69d0ab")
    rect(draw, tile * 6 + 50, 0, 29, 128, "#342013")
    rect(draw, tile * 6 + 59, 0, 13, 128, "#875426")
    rect(draw, tile * 6 + 68, 21, 8, 78, "#b17436")
    rect(draw, tile * 7 + 0, 53, 128, 60, "#2a2230")
    rect(draw, tile * 7 + 8, 46, 112, 58, "#ce6948")
    rect(draw, tile * 7 + 29, 28, 68, 28, "#df9d4c")
    rect(draw, tile * 7 + 22, 69, 18, 13, "#ffe8a0")
    rect(draw, tile * 7 + 86, 68, 18, 13, "#ffe8a0")

    # row 2: flowers, lamp, water, house body, crates, signpost, roof alt, stone
    for i in range(24):
        x = 8 + (i * 17) % 110
        y = tile + 18 + (i * 23) % 92
        rect(draw, x, y, 4, 15, "#31794f")
        rect(draw, x - 3, y - 4, 4, 4, ["#ff9ab4", "#ffe56d", "#9ee7ff"][i % 3])
    rect(draw, tile + 61, tile + 5, 5, 70, "#442a1a")
    rect(draw, tile + 43, tile + 75, 42, 8, "#8f5a31")
    rect(draw, tile + 49, tile + 83, 30, 34, "#3c2720")
    rect(draw, tile + 56, tile + 91, 16, 19, "#ffd76d")
    rect(draw, tile * 2, tile, 128, 128, "#0f6c90")
    rect(draw, tile * 2 + 4, tile + 7, 120, 14, "#45c2ca")
    for i in range(12):
        rect(draw, tile * 2 + 10 + i * 9, tile + 32 + (i * 13) % 50, 5, 34, "#83d7d7")
    rect(draw, tile * 3 + 13, tile + 20, 102, 98, "#7e5b42")
    rect(draw, tile * 3 + 24, tile + 34, 80, 16, "#ba8550")
    rect(draw, tile * 3 + 48, tile + 72, 31, 46, "#2d1d15")
    rect(draw, tile * 4 + 13, tile + 21, 42, 42, "#8a5234")
    rect(draw, tile * 4 + 72, tile + 21, 42, 42, "#8a5234")
    rect(draw, tile * 4 + 20, tile + 28, 28, 28, "#b67647")
    rect(draw, tile * 4 + 79, tile + 28, 28, 28, "#b67647")
    rect(draw, tile * 5 + 56, tile + 15, 14, 94, "#6b4224")
    rect(draw, tile * 5 + 21, tile + 35, 86, 20, "#bd7a38")
    rect(draw, tile * 5 + 33, tile + 44, 48, 8, "#f0bd65")
    rect(draw, tile * 6 + 0, tile + 70, 128, 44, "#2b2230")
    rect(draw, tile * 6 + 8, tile + 61, 112, 45, "#e4a947")
    rect(draw, tile * 6 + 34, tile + 43, 58, 22, "#f1c561")
    rect(draw, tile * 7 + 18, tile + 76, 90, 30, "#606f72")
    rect(draw, tile * 7 + 25, tile + 64, 76, 16, "#839196")
    rect(draw, tile * 7 + 40, tile + 59, 35, 7, "#b9c5c5")

    image.save("assets/original_tilemap.png")


if __name__ == "__main__":
    make_spritesheet()
    make_tilemap()
