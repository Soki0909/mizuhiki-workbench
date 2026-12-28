"""連番の画像を、動くWebPにする（Pillow と numpy が必要）。

  python scripts/readme/animate.py <コマのフォルダー> <出力.webp> <幅> <毎秒のコマ数> [画質] [ずれの上限]

ffmpeg の libwebp_anim は、前のコマとの小さな差を捨てる。水引工房の背景のようにゆっくり変わる色では、その差が
積み重なってモザイク状の跡が残る。ここでは「いま画面に出ている色」と比べ、16pxの升の平均が上限を超えてずれたら
升ごと塗り直す。変わらない升は透明にして前のコマを見せるので、大きさも抑えられる。
"""
import io
import pathlib
import struct
import sys

import numpy as np
from PIL import Image

folder, target, width, fps = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4])
quality = int(sys.argv[5]) if len(sys.argv) > 5 else 60
limit = float(sys.argv[6]) if len(sys.argv) > 6 else 1.2
cell = 16  # 圧縮の単位（マクロブロック）と同じ。ずらすと升の縁に線が出る。


def chunk(name, data):
    return name + struct.pack("<I", len(data)) + data + b"\0" * (len(data) % 2)


def u24(value):
    return struct.pack("<I", value)[:3]


files = sorted(folder.glob("*.png"))
first = Image.open(files[0])
height = round(first.height * width / first.width / cell) * cell
width = width // cell * cell
shown, frames = None, []
for file in files:
    now = np.asarray(Image.open(file).convert("RGB").resize((width, height), Image.LANCZOS)).astype(np.int16)
    if shown is None:
        mask = np.ones((height // cell, width // cell), bool)
        shown = now.copy()
    else:
        off = np.abs(now - shown).reshape(height // cell, cell, width // cell, cell, 3)
        drift = np.abs((now - shown).reshape(height // cell, cell, width // cell, cell, 3).mean(axis=(1, 3))).max(axis=2)
        mask = (drift > limit) | (off.max(axis=(1, 3, 4)) > 24) | (off.mean(axis=(1, 3, 4)) > limit * 2.2)
    if not mask.any():
        frames[-1][1] += 1
        continue
    rows, cols = np.where(mask.any(1))[0], np.where(mask.any(0))[0]
    # ANMF の位置は2px単位。升が16pxなので必ず合う。
    top, bottom, left, right = rows[0] * cell, (rows[-1] + 1) * cell, cols[0] * cell, (cols[-1] + 1) * cell
    full = mask.repeat(cell, 0).repeat(cell, 1)
    shown[full] = now[full]
    # 見せない升にも色を残す。塗る升の隣は本物の色、ほかは升の平均にして、縁へのにじみと大きさを抑える。
    near = mask.copy()
    near[1:] |= mask[:-1]; near[:-1] |= mask[1:]
    side = near.copy()
    near[:, 1:] |= side[:, :-1]; near[:, :-1] |= side[:, 1:]
    mean = now.reshape(height // cell, cell, width // cell, cell, 3).mean(axis=(1, 3)).repeat(cell, 0).repeat(cell, 1)
    paint = np.where(near.repeat(cell, 0).repeat(cell, 1)[..., None], now, mean)
    part = np.dstack([paint, full * 255]).astype(np.uint8)[top:bottom, left:right]
    image = Image.fromarray(part, "RGBA")
    if mask[rows[0] : rows[-1] + 1, cols[0] : cols[-1] + 1].all():
        image = image.convert("RGB")
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", quality=quality if frames else min(95, quality + 15), method=4, alpha_quality=100, exact=True)
    data, at, body = buffer.getvalue(), 12, b""
    while at < len(data):
        name, size = data[at : at + 4], struct.unpack("<I", data[at + 4 : at + 8])[0]
        if name in (b"ALPH", b"VP8 ", b"VP8L"):
            body += chunk(name, data[at + 8 : at + 8 + size])
        at += 8 + size + size % 2
    frames.append([(left, top, right - left, bottom - top, body), 1])

step, clock, out = 1000 / fps, 0, b""
for (left, top, w, h, body), count in frames:
    end = clock + count * step
    out += chunk(b"ANMF", u24(left // 2) + u24(top // 2) + u24(w - 1) + u24(h - 1) + u24(round(end) - round(clock)) + b"\0" + body)
    clock = end
head = chunk(b"VP8X", bytes([0x12, 0, 0, 0]) + u24(width - 1) + u24(height - 1)) + chunk(b"ANIM", b"\0\0\0\0\0\0")
target.write_bytes(b"RIFF" + struct.pack("<I", 4 + len(head) + len(out)) + b"WEBP" + head + out)
print(target.name, f"{width}x{height}", len(frames), "コマ", target.stat().st_size // 1024, "KB")
# 動きを減らす設定の人に見せる1枚
still = target.with_name(target.stem + "-still.webp")
Image.open(files[0]).convert("RGB").resize((width, height), Image.LANCZOS).save(still, "WEBP", quality=84, method=6)
