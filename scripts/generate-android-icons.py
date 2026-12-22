#!/usr/bin/env python3
"""Android用アイコンとスプラッシュ画像を生成する。

リポジトリはテキストファイルのみで管理するため、PNGはコミットせず、
ルートの kotoba_icon-512.png からCI（およびローカル）で生成する。

生成物:
  android/app/src/main/res/mipmap-<密度>/ic_launcher.png
  android/app/src/main/res/mipmap-<密度>/ic_launcher_foreground.png
  android/app/src/main/res/mipmap-<密度>/ic_launcher_round.png（円形マスク）
  android/app/src/main/res/drawable*/splash.png（背景 #FAFAFA にアイコン中央配置）

使い方: python3 scripts/generate-android-icons.py   （要 Pillow）
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SOURCE_ICON = ROOT / "kotoba_icon-512.png"
RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"

# mipmap 密度ごとの一辺（px）
MIPMAP_SIZES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

# splash.png の寸法（Capacitor既定の配置に合わせる）
SPLASH_SIZES = {
    "drawable": (480, 320),
    "drawable-land-mdpi": (480, 320),
    "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
    "drawable-port-mdpi": (320, 480),
    "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
}

SPLASH_BACKGROUND = (250, 250, 250, 255)  # #FAFAFA（adaptive icon背景と同色）
SPLASH_ICON_RATIO = 0.4  # 短辺に対するアイコンの大きさ


def save(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="PNG")
    print(f"生成: {path.relative_to(ROOT)} ({image.width}x{image.height})")


def round_masked(icon: Image.Image, size: int) -> Image.Image:
    """円形に切り抜いたアイコンを返す（縁を滑らかにするため4倍で描画）。"""
    scale = 4
    big = icon.resize((size * scale, size * scale), Image.LANCZOS)
    mask = Image.new("L", (size * scale, size * scale), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * scale, size * scale), fill=255)
    big.putalpha(mask)
    return big.resize((size, size), Image.LANCZOS)


def main() -> None:
    if not SOURCE_ICON.exists():
        raise SystemExit(f"元アイコンが見つかりません: {SOURCE_ICON}")
    icon = Image.open(SOURCE_ICON).convert("RGBA")

    for density, size in MIPMAP_SIZES.items():
        folder = RES_DIR / f"mipmap-{density}"
        resized = icon.resize((size, size), Image.LANCZOS)
        save(resized, folder / "ic_launcher.png")
        save(resized, folder / "ic_launcher_foreground.png")
        save(round_masked(icon, size), folder / "ic_launcher_round.png")

    for folder_name, (width, height) in SPLASH_SIZES.items():
        canvas = Image.new("RGBA", (width, height), SPLASH_BACKGROUND)
        icon_size = int(min(width, height) * SPLASH_ICON_RATIO)
        resized = icon.resize((icon_size, icon_size), Image.LANCZOS)
        canvas.alpha_composite(
            resized, ((width - icon_size) // 2, (height - icon_size) // 2)
        )
        save(canvas.convert("RGB"), RES_DIR / folder_name / "splash.png")


if __name__ == "__main__":
    main()
