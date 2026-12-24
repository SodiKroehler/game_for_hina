"""Turn the two scanned paintings into everything the garden shows.

Usage: python scripts/cut_paintings.py SPRITES_SCAN BACKGROUND_SCAN GRASSES_SCAN PUBLIC_DIR
PUBLIC_DIR is public/forGma. Coordinates below belong to these scans (art_scans/),
which lie on their side: the top of every picture points left.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

TULIPS = {  # left, top, right, bottom on the scan
    "tulip_1": (930, 1580, 1420, 1890),  # tiny bud
    "tulip_2": (100, 1465, 725, 1905),   # green bud
    "tulip_3": (80, 820, 720, 1290),     # some red
    "tulip_4": (80, 85, 720, 670),       # full bloom
}
# box: whole butterfly. edge: line between wing and body. mid: the body's centre line.
# joint: how far along the body the two wing halves meet
BUTTERFLIES = {
    1: dict(box=(850, 25, 1360, 420), mid=381, joint=1152, at=(940, 300), edge=[
        (535, 290), (570, 260), (620, 248), (665, 262), (690, 275), (740, 252), (830, 246),
        (930, 254), (1010, 283), (1090, 278), (1180, 298), (1262, 340), (1262, 440), (535, 440)]),
    2: dict(box=(895, 735, 1385, 1150), mid=1102, joint=1170, at=(980, 1000), edge=[
        (455, 330), (480, 310), (520, 290), (580, 298), (625, 318), (680, 300), (760, 288),
        (830, 298), (890, 345), (940, 370), (1000, 362), (1070, 350), (1150, 360), (1200, 385),
        (1250, 420), (1250, 560), (455, 560)]),
}
BACKGROUND_BOX = (12, 62, 1436, 1798)  # inside the tape and the torn edge
PAPER = 224
# the three used from the grasses page: left, top, right, bottom
GRASSES = {"grass": (530, 822, 886, 1368), "clover": (735, 108, 932, 318), "flower": (512, 88, 662, 232)}


def paint_mask(px, biggest_only=True):
    """Where there is paint, including little white flecks inside it but not real gaps."""
    ink = ndimage.binary_closing(np.pad(px.min(axis=2) < PAPER, 4), iterations=2)[4:-4, 4:-4]
    holes, n = ndimage.label(~ink)
    area = np.bincount(holes.ravel())
    ink |= (area < 250)[holes]
    lab, _ = ndimage.label(ink)
    area = np.bincount(lab.ravel())
    area[0] = 0
    return lab == area.argmax() if biggest_only else (area > 60)[lab]


def with_alpha(px, mask):
    """Soft-edged cutout; colour at the rim is borrowed from just inside so no white shows."""
    core = ndimage.binary_erosion(mask, iterations=2)
    core = core if core.sum() > 0.4 * mask.sum() else mask
    idx = ndimage.distance_transform_edt(~core, return_distances=False, return_indices=True)
    rgb = np.where((mask & (px.min(axis=2) < 200))[..., None], px, px[tuple(idx)])
    alpha = ndimage.gaussian_filter(mask.astype(float), 0.8)
    return np.dstack([rgb, (alpha * 255)]).astype(np.uint8)


def painted_cutout(px):
    """A tulip with no paper showing: slivers of white inside the pencil line take on the
    paint next to them, and the grey outline becomes a deeper shade of that paint."""
    mask = paint_mask(px)
    ball = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    mask = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, ball) > 0  # stray dabs off
    smooth = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 2.2)
    alpha = np.clip((smooth - 0.62) * 5 + 0.5, 0, 1)  # an even edge, a hair inside the line

    p = px.astype(np.float32)
    lo, chroma = p.min(axis=2), p.max(axis=2) - p.min(axis=2)
    depth = ndimage.distance_transform_edt(mask)
    paint = mask & (chroma > 70) & (lo < 165)
    near = p[tuple(ndimage.distance_transform_edt(~paint, return_distances=False, return_indices=True))]
    near = cv2.GaussianBlur(near, (0, 0), 3)
    # bare or barely painted paper
    bare = np.clip((lo - 135) / 60, 0, 1) * np.clip((22 - depth) / 12, 0, 1)
    bare = np.where(chroma < 45, np.maximum(bare, np.clip((lo - 150) / 30, 0, 1) * (depth < 12)), bare)
    out = p + (near - p) * cv2.GaussianBlur(bare.astype(np.float32), (0, 0), 0.8)[..., None]
    # pencil along the rim
    line = (depth < 9) & (chroma < 48) & (lo < 175)
    line = cv2.GaussianBlur(line.astype(np.float32), (0, 0), 0.9)[..., None]
    out += (near * 0.62 - out) * line
    # deeper, richer colour, the leaves most of all, so she can pick the flowers out
    out = np.clip(out, 0, 255)
    leaf = cv2.GaussianBlur((out[..., 1] > out[..., 0]).astype(np.float32), (0, 0), 1.5)[..., None]
    out = 255 * (out / 255) ** (1.2 + 0.55 * leaf)
    grey = out.mean(axis=2, keepdims=True)
    out = grey + (out - grey) * 1.08
    return np.dstack([np.clip(out, 0, 255), alpha * 255]).astype(np.uint8)


def feathered(px, green=True):
    """Loose brushwork with no outline: the thinner the paint, the more see-through,
    and thin edges take the colour of the fuller paint beside them so no paper shows."""
    p = px.astype(np.float32)
    lo, chroma = p.min(axis=2), p.max(axis=2) - p.min(axis=2)
    a = np.clip((232 - lo) / 110, 0, 1) * np.clip((chroma - 18) / 25, 0, 1)
    if green:
        a[ndimage.binary_dilation(p[..., 0] > p[..., 1] + 8, iterations=4)] = 0  # an orange neighbour
    lab, _ = ndimage.label(ndimage.binary_dilation(a > 0.15, iterations=4))
    area = np.bincount(lab.ravel())
    area[0] = 0
    a *= (area > 0.04 * area.max())[lab]  # dust, bits of the next painting
    full = (a > 0.9) & (lo < 125)
    near = p[tuple(ndimage.distance_transform_edt(~full, return_distances=False, return_indices=True))]
    near = cv2.GaussianBlur(near, (0, 0), 1.5)
    thin = np.clip((lo - 95) / 60, 0, 1)[..., None]
    a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.8)
    return np.dstack([p + (near - p) * thin, a * 255]).astype(np.uint8)


def grass(scan, name):
    x0, y0, x1, y1 = GRASSES[name]
    a = upright(feathered(scan[y0:y1, x0:x1], green=name != "flower")).copy()
    ys, xs = np.where(a[..., 3] > 20)
    a = a[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    if name == "grass":  # soft all round, most of all where it meets the ground
        h, w = a.shape[:2]
        y, x = np.mgrid[0:h, 0:w]
        side = np.clip(np.minimum(x, w - 1 - x) / (w * 0.16), 0, 1)
        top = np.clip(y / (h * 0.2), 0, 1)
        # the ground line is a shallow curve, not a straight cut
        ground = h * (0.98 - 0.3 * ((x - w / 2) / (w / 2)) ** 2)
        base = np.clip((ground - y) / (h * 0.42), 0, 1)
        soft = side * top * base * base * (3 - 2 * base)
        a[..., 3] = (cv2.GaussianBlur(a[..., 3], (0, 0), 1.1) * soft).astype(np.uint8)
    if name != "flower":  # calm the green so it belongs to the background
        rgb = a[..., :3].astype(np.float32)
        if name == "clover":  # soften the dark drying lines
            rgb = 0.45 * rgb + 0.55 * cv2.GaussianBlur(rgb, (0, 0), 4)
            a[..., 3] = cv2.GaussianBlur(a[..., 3], (0, 0), 1.6)
        grey = rgb.mean(axis=2, keepdims=True)
        a[..., :3] = np.clip((grey + (rgb - grey) * 0.95) * (0.88, 0.94, 0.9), 0, 255).astype(np.uint8)
    else:  # the ochre it has on paper; the scan runs pink
        a[..., :3] = (a[..., :3] * (0.88, 0.98, 0.65)).astype(np.uint8)
    return Image.fromarray(a)


def varied(img, rng, size, turn, lean, shade=1.0, fade=1.0):
    """A copy turned, leaned, stretched, maybe flipped and slightly recoloured."""
    k = size / img.height
    th, sh = np.radians(rng.uniform(-turn, turn)), rng.uniform(-lean, lean)
    m = np.array([[np.cos(th), -np.sin(th)], [np.sin(th), np.cos(th)]]) @ np.array([[1, sh], [0, 1]])
    m = m @ np.diag([k * rng.uniform(0.8, 1.15) * rng.choice([-1, 1]), k * rng.uniform(0.85, 1.15)])
    side = int(max(img.size) * k * 1.7)
    inv = np.linalg.inv(m)
    off = np.array(img.size) / 2 - inv @ np.array([side / 2, side / 2])
    out = img.convert("RGBa").transform(
        (side, side), Image.AFFINE, (inv[0, 0], inv[0, 1], off[0], inv[1, 0], inv[1, 1], off[1]), Image.BICUBIC
    ).convert("RGBA")
    a = np.asarray(out).astype(np.float32).copy()
    a[..., :3] *= shade * rng.uniform(0.95, 1.04)
    a[..., 3] *= fade
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def patch(kind, art, seed, w, h, count, size):
    """Many overlapping copies in a loose oval: back ones first, smaller and darker."""
    rng = np.random.default_rng(seed)
    img = Image.new("RGBA", (w, h))
    spots = []
    for _ in range(count):
        ang, rad = rng.uniform(0, 2 * np.pi), rng.uniform(0, 1) ** 0.6
        spots.append((w / 2 + np.cos(ang) * rad * w * 0.33, h * 0.56 + np.sin(ang) * rad * h * 0.2, rad))
    for x, y, rad in sorted(spots, key=lambda q: q[1]):
        near = (y / h - 0.36) / 0.4
        s = size * (0.75 + 0.35 * near) * (1.1 - 0.4 * rad)
        turn, lean = (9, 0.35) if kind == "grass" else (50, 0.2)
        one = varied(art[kind], rng, s, turn, lean, 0.8 + 0.16 * near, 0.95)
        img.alpha_composite(one, (max(0, int(x - one.width / 2)), max(0, int(y - one.height / 2))))
    return img


def upright(rgba):
    return np.rot90(rgba, -1)


def tulip(scan, box):
    x0, y0, x1, y1 = box
    px = scan[y0:y1, x0:x1]
    a = upright(painted_cutout(px)).copy()
    ys, xs = np.where(a[..., 3] > 20)
    a = a[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    # the cut end of the stem melts into the grass
    n = 16
    a[-n:, :, 3] = (a[-n:, :, 3] * np.linspace(1, 0, n)[:, None]).astype(np.uint8)
    # centre the picture on the foot of the stem, so a plant doesn't jump as it grows
    foot = np.where(a[-30:-20, :, 3].max(axis=0) > 128)[0]
    cx = int((foot[0] + foot[-1]) / 2)
    half = max(cx, a.shape[1] - cx)
    return np.pad(a, ((0, 0), (half - cx, half - (a.shape[1] - cx)), (0, 0)))


def butterfly(scan, box, mid, joint, at, edge):
    x0, y0, x1, y1 = box
    px = scan[y0:y1, x0:x1]
    body = Image.new("L", (x1 - x0, y1 - y0))
    ImageDraw.Draw(body).polygon([(at[0] + x / 4 - x0, at[1] + y / 4 - y0) for x, y in edge], fill=255)
    below = np.asarray(body) > 0
    paint = paint_mask(px, biggest_only=False)
    lab, _ = ndimage.label(paint & ~below)
    area = np.bincount(lab.ravel())
    area[0] = 0
    wing_mask = lab == area.argmax()
    # the body, plus the antenna: the only other thing low down and ahead of the wing's root
    antenna_box = np.zeros_like(below)
    antenna_box[mid - y0 - 90 :, : joint - 60 - x0] = True
    rest = paint & below
    lab, n = ndimage.label(paint & ~below & ~wing_mask)
    for i in range(1, n + 1):
        piece = lab == i
        if piece.sum() > 60 and antenna_box[piece].all():
            rest |= piece

    wing = with_alpha(px, wing_mask)[: mid - y0]
    xs = np.where(wing[..., 3].max(axis=0) > 20)[0]
    ys = np.where(wing[..., 3].max(axis=1) > 20)[0]
    wing = upright(wing[ys[0] :, xs[0] : xs[-1] + 1])

    # head to the right, second antenna mirrored from the first
    reach = mid - y0
    b = with_alpha(px, rest)
    b = np.pad(b, ((0, max(0, 2 * reach - b.shape[0])), (0, 0), (0, 0)))[: 2 * reach]
    antenna = b[..., 3] > 0
    antenna[:, int(at[0] + (545 if at[0] == 940 else 480) / 4 - x0) :] = False
    twin = np.where(antenna[::-1, :, None], b[::-1], 0)
    b = np.where(b[..., 3:] > 0, b, twin)
    xs = np.where(b[..., 3].max(axis=0) > 20)[0]
    ys = np.where(b[..., 3].max(axis=1) > 20)[0]
    r = max(reach - ys[0], ys[-1] - reach) + 1
    b = b[reach - r : reach + r, xs[0] : xs[-1] + 1][:, ::-1]
    wing_left = x0 + np.where(wing_mask.any(axis=0))[0][0]
    shape = dict(wing=[wing.shape[1], wing.shape[0]], hinge=round(float((joint - wing_left) / wing.shape[0]), 3),
                 body=[b.shape[1], b.shape[0]], joint=round(float((x0 + xs[-1] - joint) / b.shape[1]), 3))
    return wing, b, shape


def main(sprites, background, grasses, public):
    out = Path(public) / "sprites"
    scan = np.asarray(Image.open(sprites).convert("RGB"))
    sizes, shapes = {}, {}
    for name, box in TULIPS.items():
        img = Image.fromarray(tulip(scan, box).copy())
        img.save(out / f"{name}.png", optimize=True)
        sizes[name] = list(img.size)
    for n, spec in BUTTERFLIES.items():
        wing, body, shapes[n] = butterfly(scan, **spec)
        Image.fromarray(wing.copy()).save(out / f"wing_{n}.png", optimize=True)
        Image.fromarray(body.copy()).save(out / f"body_{n}.png", optimize=True)
    page = np.asarray(Image.open(grasses).convert("RGB"))
    art = {name: grass(page, name) for name in GRASSES}
    made = {
        "grass_1": patch("grass", art, 3, 900, 460, 7, 230),
        "grass_2": patch("grass", art, 8, 620, 420, 4, 240),
        "grass_3": patch("grass", art, 21, 420, 360, 2, 230),
        "clover_1": patch("clover", art, 5, 760, 420, 15, 165),
        "clover_2": patch("clover", art, 12, 500, 340, 8, 160),
        "foot_1": varied(art["grass"], np.random.default_rng(1), 200, 4, 0.2, 0.9),
        "foot_2": varied(art["grass"], np.random.default_rng(4), 200, 4, 0.2, 0.9),
        "flower_1": varied(art["flower"], np.random.default_rng(2), 60, 25, 0.1, 0.95, 0.6),
    }
    for name, img in made.items():
        img = img.crop(img.getbbox())
        img.save(out / f"{name}.png", optimize=True)
        sizes[name] = list(img.size)
    (out / "sizes.json").write_text(json.dumps(sizes, indent=1) + "\n")
    (out / "butterflies.json").write_text(json.dumps(shapes, indent=1) + "\n")

    bg = Image.open(background).convert("RGB").crop(BACKGROUND_BOX).transpose(Image.ROTATE_270)
    bg.save(out / "background.jpg", quality=92)

    # home-screen icon: the bloom on a patch of the painted grass
    side = 520
    icon = bg.crop((600, 700, 600 + side, 700 + side)).convert("RGBA")
    bloom = Image.open(out / "tulip_4.png")
    bloom.thumbnail((side * 0.86, side * 0.86), Image.LANCZOS)
    icon.alpha_composite(bloom, ((side - bloom.width) // 2, (side - bloom.height) // 2))
    for file, px in {"icon-512": 512, "icon-192": 192, "apple-touch-icon": 180}.items():
        icon.convert("RGB").resize((px, px), Image.LANCZOS).save(Path(public) / f"{file}.png")
    # browser-tab icon: just the flower head, so it reads when tiny
    head = Image.open(out / "tulip_4.png").crop((0, 0, 470, 450))
    tab = head.crop(head.getbbox())
    square = Image.new("RGBA", (max(tab.size),) * 2)
    square.alpha_composite(tab, ((square.width - tab.width) // 2, (square.height - tab.height) // 2))
    square.save(Path(public).parents[1] / "src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print(sizes, shapes, bg.size)


if __name__ == "__main__":
    main(*sys.argv[1:5])
