"""Gera figurinas.woff2: as silhuetas das peças pretas do mpchess nos códigos ♔ a ♙.

Uso: pip install fonttools brotli; python gerar.py <pasta com bK.svg … bP.svg> figurinas.woff2
"""
import re
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.misc.transform import Transform
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

ORDER = "KQRBNP"
EM = 1000
SCALE = 112  # unidades por milímetro do desenho: a peça fica um pouco acima das maiúsculas
FLOOR = 8.72  # base da peça, em mm

source, target = Path(sys.argv[1]), sys.argv[2]
glyphs = {".notdef": TTGlyphPen(None).glyph(), "space": TTGlyphPen(None).glyph()}
metrics = {".notdef": (EM, 0), "space": (300, 0)}
cmap = {32: "space"}

for index, piece in enumerate(ORDER):
    pen = TTGlyphPen(None)
    svg = (source / f"b{piece}.svg").read_text()
    for d, kind, numbers in re.findall(r'<path d="([^"]+)".*?transform="(\w+)\(([^)]+)\)"', svg):
        n = [float(x) for x in numbers.split()]
        local = Transform(*n) if kind == "matrix" else Transform(n[0], 0, 0, n[0], 0, 0)
        page = Transform(SCALE, 0, 0, -SCALE, -1.35 * SCALE, FLOOR * SCALE)
        parse_path(d, TransformPen(Cu2QuPen(pen, 1.0), page.transform(local)))
    name = f"piece{piece}"
    glyphs[name] = pen.glyph()
    metrics[name] = (round(7.7 * SCALE), 0)
    cmap[0x2654 + index] = name

font = FontBuilder(EM, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(cmap)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics(
    {name: (width, glyphs[name].xMin if glyphs[name].numberOfContours else 0) for name, (width, _) in metrics.items()}
)
font.setupHorizontalHeader(ascent=800, descent=-200)
font.setupNameTable({"familyName": "Figurinas", "styleName": "Regular"})
font.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=900, usWinDescent=200)
font.setupPost()
font.font.flavor = "woff2"
font.save(target)
