"""Centre-crop to 4:3 and shrink to 640x480 WebP. Usage: python3 -I shrink.py IN OUT"""
import sys
from PIL import Image, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as im:
    im = ImageOps.exif_transpose(im).convert("RGB")
    im = ImageOps.fit(im, (640, 480), Image.Resampling.LANCZOS)
    im.save(dst, "WEBP", quality=72, method=6)
