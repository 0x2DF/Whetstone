"""Makes the Android launcher icons and splash picture from the web app's favicon.

The favicon's drawing goes on the adaptive icon's foreground, its paper colour on the
background. Microsoft Edge draws the SVG, because it is already on every Windows PC, and
Pillow resizes it. Run it again after changing apps/web/public/favicon.svg:

    python scripts/make-icons.py
"""

import re
import subprocess
import tempfile
import time
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent.parent
FAVICON = HERE.parent / "apps" / "web" / "public" / "favicon.svg"
RES = HERE / "android" / "app" / "src" / "main" / "res"
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
PAPER = "#f1e9d8"
SIZE = 432  # the largest foreground, xxxhdpi

# Adaptive foreground is 108dp; launchers show at least the middle 66dp.
FOREGROUND = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
LEGACY = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def drawing() -> str:
    """The favicon without its card and border, centred in a 108-unit square."""
    svg = FAVICON.read_text(encoding="utf-8")
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    inner = re.sub(r"<rect[^>]*/>", "", inner, count=2)
    # The drawing spans about 29 units from y 1.5 to 30.3; fit it in 62 of the 108.
    scale = 62 / 29
    dx, dy = 54 - 16 * scale, 54 - 15.9 * scale
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" '
        f'width="{SIZE}" height="{SIZE}">'
        f'<g transform="translate({dx:.3f} {dy:.3f}) scale({scale:.4f})">{inner}</g></svg>'
    )


def render(svg: str, out: Path) -> None:
    # Edge's launcher returns before the screenshot is written, so wait for the file.
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page = Path(tmp) / "icon.html"
        page.write_text(
            "<!doctype html><style>html,body{margin:0;background:transparent}"
            f"svg{{display:block}}</style>{svg}",
            encoding="utf-8",
        )
        subprocess.run(
            [
                str(EDGE),
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                "--default-background-color=00000000",
                f"--user-data-dir={tmp}",
                f"--window-size={SIZE},{SIZE}",
                f"--screenshot={out}",
                page.as_uri(),
            ],
            check=True,
            capture_output=True,
        )
        for _ in range(60):
            if out.exists() and out.stat().st_size > 0:
                time.sleep(0.5)
                return
            time.sleep(0.5)
        raise RuntimeError("Edge did not write the picture")


def main() -> None:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        shot = Path(tmp) / "foreground.png"
        render(drawing(), shot)
        with Image.open(shot) as image:
            foreground = image.convert("RGBA").crop((0, 0, SIZE, SIZE))

    full = Image.new("RGBA", (SIZE, SIZE), PAPER)
    full.alpha_composite(foreground)

    for density, size in FOREGROUND.items():
        folder = RES / f"mipmap-{density}"
        foreground.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher_foreground.png")

    # For launchers that ignore adaptive icons: the middle 72 of 108, as a rounded square and a circle.
    middle = full.crop((SIZE * 18 // 108, SIZE * 18 // 108, SIZE * 90 // 108, SIZE * 90 // 108))
    for density, size in LEGACY.items():
        folder = RES / f"mipmap-{density}"
        icon = middle.resize((size, size), Image.LANCZOS)
        square = Image.new("L", (size, size), 0)
        ImageDraw.Draw(square).rounded_rectangle((0, 0, size - 1, size - 1), size // 6, fill=255)
        rounded = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        rounded.paste(icon, mask=square)
        rounded.save(folder / "ic_launcher.png")
        circle = Image.new("L", (size, size), 0)
        ImageDraw.Draw(circle).ellipse((0, 0, size - 1, size - 1), fill=255)
        round_icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        round_icon.paste(icon, mask=circle)
        round_icon.save(folder / "ic_launcher_round.png")

    # The splash screen shows the drawing in the middle of the paper colour.
    (RES / "drawable-nodpi").mkdir(exist_ok=True)
    foreground.resize((288, 288), Image.LANCZOS).save(RES / "drawable-nodpi" / "splash_icon.png")
    print("Icons written to", RES)


if __name__ == "__main__":
    main()
