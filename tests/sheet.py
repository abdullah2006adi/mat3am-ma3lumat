"""لوحة تجمع لقطات بادئة معينة: python tests/sheet.py p 3 960"""
import glob
import os
import sys

from PIL import Image

prefix, cols, width = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
only = sys.argv[4].split(",") if len(sys.argv) > 4 else None
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots")
files = sorted(glob.glob(os.path.join(root, prefix + "-*.png")))
if only:
    files = [f for f in files if any(os.path.basename(f).startswith(f"{prefix}-{o}") for o in only)]
ims = [Image.open(f).convert("RGB") for f in files]
h = max(round(i.height * width / i.width) for i in ims)
rows = -(-len(ims) // cols)
sheet = Image.new("RGB", (cols * width + (cols - 1) * 6, rows * h + (rows - 1) * 6), (90, 90, 90))
for k, i in enumerate(ims):
    sheet.paste(i.resize((width, round(i.height * width / i.width)), Image.LANCZOS), ((k % cols) * (width + 6), (k // cols) * (h + 6)))
out = os.path.join(root, f"_{prefix}.jpg")
sheet.save(out, quality=88)
print(out, sheet.size)
