"""صورة المرجع بجانب اللعبة: python tests/compare.py <المشهد> <لقطة من shots> [يسار,أعلى,عرض,ارتفاع لقصّ اللعبة]
الناتج comparisons/<المشهد>.jpg، يساراً صورتك ويميناً اللعبة، بالارتفاع نفسه وبلا أي تعديل في الألوان."""
import glob
import os
import sys

from PIL import Image

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
scene, shot = sys.argv[1:3]
ref = Image.open(glob.glob(os.path.join(root, "references", f"scene*-{scene}.jpeg"))[0]).convert("RGB")
game = Image.open(os.path.join(root, "shots", shot + ".png")).convert("RGB")
if len(sys.argv) > 3:
    x, y, w, h = map(int, sys.argv[3].split(","))
    game = game.crop((x, y, x + w, y + h))
H = 900
pair = [i.resize((round(i.width * H / i.height), H), Image.LANCZOS) for i in (ref, game)]
out = Image.new("RGB", (pair[0].width + pair[1].width + 12, H), (90, 90, 90))
out.paste(pair[0], (0, 0))
out.paste(pair[1], (pair[0].width + 12, 0))
p = os.path.join(root, "comparisons", scene + ".jpg")
out.save(p, quality=90)
print(p, "reference", ref.size, "game", game.size, "->", out.size)
