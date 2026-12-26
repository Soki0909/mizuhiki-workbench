"""画面で使う文字だけの書体を作る（fonttools と brotli が必要）。

  python product/fonts/subset.py <ShipporiMinchoB1-SemiBold.ttf> <ZenKakuGothicNew-Medium.ttf> <ZenKakuGothicNew-Bold.ttf>

元の書体は google/fonts の ofl/shipporiminchob1 と ofl/zenkakugothicnew（SIL Open Font License 1.1）。
文字は画面のソースから集め、glyphs.txt に残す（product/tests/studio.test.mjs が漏れを検査する）。
利用者が付けた名前などに含まれるほかの文字は、端末の書体で表示する。
"""
import pathlib
import sys

from fontTools import subset

here = pathlib.Path(__file__).parent
product = here.parent
sources = [
    product / "index.html",
    product / "edit/index.html",
    product / "knots/shapes/index.json",
    *sorted((product / "src").rglob("*.mjs")),
]
glyphs = {c for path in sources for c in path.read_text(encoding="utf8") if c.isprintable()}
for first, last in ((0x20, 0x7E), (0x3041, 0x3096), (0x30A1, 0x30FC)):
    glyphs |= {chr(c) for c in range(first, last + 1)}
glyphs |= set("　、。・「」（）〜―…！？ー％×")
text = "".join(sorted(glyphs))
(here / "glyphs.txt").write_text(text, encoding="utf8", newline="\n")
for source, name in zip(sys.argv[1:], ("display", "text-500", "text-700")):
    options = subset.Options(flavor="woff2", layout_features=["palt", "vpal", "kern", "calt", "liga", "ccmp", "tnum", "vert", "vrt2", "vkrn"], hinting=False)
    font = subset.load_font(source, options)
    worker = subset.Subsetter(options)
    worker.populate(text=text)
    worker.subset(font)
    target = here / f"{name}.woff2"
    subset.save_font(font, target, options)
    print(target.name, target.stat().st_size // 1024, "KB", len(text), "glyphs")
