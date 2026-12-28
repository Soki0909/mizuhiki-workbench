"""READMEの図で使う見出し用の書体を作る（fonttools と brotli が必要）。

  python scripts/readme/font.py <ShipporiMinchoB1-SemiBold.ttf>

アプリと同じ Shippori Mincho B1（SIL OFL 1.1。product/fonts/OFL-ShipporiMinchoB1.txt）から、READMEに出てくる字だけを取り出す。
"""
import pathlib
import sys

from fontTools import subset

here = pathlib.Path(__file__).parent
readme = (here.parents[1] / "README.md").read_text(encoding="utf8")
text = "".join(sorted({c for c in readme if c.isprintable()} | {chr(c) for c in range(0x20, 0x7F)} | set("　結雪下一二三四五六七八九十本")))
options = subset.Options(flavor="woff2", layout_features=["palt", "vpal", "kern", "liga", "ccmp", "vert", "vrt2", "vkrn"], hinting=False)
font = subset.load_font(sys.argv[1], options)
missing = [c for c in text if ord(c) not in font.getBestCmap()]
worker = subset.Subsetter(options)
worker.populate(text=text)
worker.subset(font)
subset.save_font(font, here / "display.woff2", options)
print((here / "display.woff2").stat().st_size // 1024, "KB", len(text), "字", "書体にない字:", missing)
