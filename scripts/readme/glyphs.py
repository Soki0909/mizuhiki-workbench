"""見出しに使う字を、Shippori Mincho B1（SIL OFL）から輪郭として取り出す（fontTools が必要）。

  python -I scripts/readme/glyphs.py <ShipporiMinchoB1-SemiBold.ttf> <使う字>   → scripts/readme/glyphs.json

見出しのSVGごとに書体を埋め込むと重いので、題字と見出しだけは輪郭で描く。1字は 1000 の枡に合わせてある。
"""
import json
import pathlib
import sys

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1])
glyphs, cmap, scale = font.getGlyphSet(), font.getBestCmap(), 1000 / font["head"].unitsPerEm
table = {}
for char in sorted(set(sys.argv[2])):
    name = cmap[ord(char)]
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, 0, 0)))
    table[char] = [round(glyphs[name].width * scale), pen.getCommands()]
target = pathlib.Path(__file__).with_name("glyphs.json")
target.write_text(json.dumps(table, ensure_ascii=False, indent=0) + "\n", encoding="utf8", newline="\n")
print(target, len(table), "字")
