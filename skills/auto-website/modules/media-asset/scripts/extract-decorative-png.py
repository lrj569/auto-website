#!/usr/bin/env python3
"""
Extract a clean alpha-transparent decorative PNG from a solid-studio-background image
and enforce a strict 4-edge zero-clipping check (preventing half-cut/incomplete assets).
Works with Python Pillow when available, or pure Python stdlib + FFmpeg raw RGBA pipe.
"""
from __future__ import annotations

import argparse
import collections
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path


def decode_rgba(input_path: Path) -> tuple[int, int, bytearray]:
    try:
        from PIL import Image  # type: ignore

        with Image.open(input_path) as img:
            rgba = img.convert("RGBA")
            w, h = rgba.size
            return w, h, bytearray(rgba.tobytes())
    except ImportError:
        pass

    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("Missing both Pillow and ffmpeg/ffprobe for RGBA decoding.")

    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height",
            "-of",
            "json",
            str(input_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(probe.stdout)["streams"][0]
    w, h = int(info["width"]), int(info["height"])
    raw = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(input_path),
            "-frames:v",
            "1",
            "-pix_fmt",
            "rgba",
            "-f",
            "rawvideo",
            "pipe:1",
        ],
        capture_output=True,
        check=True,
    ).stdout
    if len(raw) != w * h * 4:
        raise RuntimeError(f"Unexpected RGBA byte length {len(raw)} for {w}x{h}")
    return w, h, bytearray(raw)


def encode_rgba_png(output_path: Path, w: int, h: int, buf: bytearray) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = output_path.with_suffix(".tmp.png")
    try:
        from PIL import Image  # type: ignore

        img = Image.frombytes("RGBA", (w, h), bytes(buf))
        img.save(tmp_path, format="PNG", optimize=True)
        tmp_path.replace(output_path)
        return
    except ImportError:
        pass

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgba",
            "-s",
            f"{w}x{h}",
            "-i",
            "pipe:0",
            "-frames:v",
            "1",
            str(tmp_path),
        ],
        input=bytes(buf),
        capture_output=True,
        check=True,
    )
    tmp_path.replace(output_path)


def estimate_corner_key_color(w: int, h: int, buf: bytearray) -> tuple[float, float, float]:
    patch = max(2, min(12, w // 20, h // 20))
    samples: list[tuple[int, int, int]] = []
    corners = [
        (0, 0),
        (w - patch, 0),
        (0, h - patch),
        (w - patch, h - patch),
    ]
    for cx, cy in corners:
        for y in range(cy, cy + patch):
            for x in range(cx, cx + patch):
                idx = (y * w + x) * 4
                if buf[idx + 3] > 200:
                    samples.append((buf[idx], buf[idx + 1], buf[idx + 2]))
    if not samples:
        return (255.0, 255.0, 255.0)
    samples_r = sorted(s[0] for s in samples)
    samples_g = sorted(s[1] for s in samples)
    samples_b = sorted(s[2] for s in samples)
    mid = len(samples) // 2
    return (float(samples_r[mid]), float(samples_g[mid]), float(samples_b[mid]))


def extract_and_verify(
    input_path: Path,
    output_path: Path,
    tolerance: float = 34.0,
    feather: float = 18.0,
    max_border_touch_ratio: float = 0.004,
) -> dict:
    w, h, buf = decode_rgba(input_path)

    # Check if input already carries a genuine transparent background
    transparent_corners = sum(
        1
        for (x, y) in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
        if buf[(y * w + x) * 4 + 3] < 16
    )

    if transparent_corners < 3:
        key_r, key_g, key_b = estimate_corner_key_color(w, h, buf)
        hard_sq = tolerance * tolerance
        soft_hi = tolerance + feather

        visited = bytearray(w * h)
        queue: collections.deque[int] = collections.deque()

        def color_dist_sq(p_idx: int) -> float:
            o = p_idx * 4
            dr = buf[o] - key_r
            dg = buf[o + 1] - key_g
            db = buf[o + 2] - key_b
            return dr * dr + dg * dg + db * db

        # Seed flood-fill from outer border pixels that match the studio key color
        for x in range(w):
            for y in (0, h - 1):
                p = y * w + x
                if not visited[p] and color_dist_sq(p) <= hard_sq:
                    visited[p] = 1
                    queue.append(p)
        for y in range(h):
            for x in (0, w - 1):
                p = y * w + x
                if not visited[p] and color_dist_sq(p) <= hard_sq:
                    visited[p] = 1
                    queue.append(p)

        while queue:
            curr = queue.popleft()
            buf[curr * 4 + 3] = 0
            cx, cy = curr % w, curr // w
            if cx > 0:
                nb = curr - 1
                if not visited[nb] and color_dist_sq(nb) <= hard_sq:
                    visited[nb] = 1
                    queue.append(nb)
            if cx + 1 < w:
                nb = curr + 1
                if not visited[nb] and color_dist_sq(nb) <= hard_sq:
                    visited[nb] = 1
                    queue.append(nb)
            if cy > 0:
                nb = curr - w
                if not visited[nb] and color_dist_sq(nb) <= hard_sq:
                    visited[nb] = 1
                    queue.append(nb)
            if cy + 1 < h:
                nb = curr + w
                if not visited[nb] and color_dist_sq(nb) <= hard_sq:
                    visited[nb] = 1
                    queue.append(nb)

        # Feather & de-fringe foreground boundary pixels adjacent to cleared background
        for y in range(h):
            row_off = y * w
            for x in range(w):
                p = row_off + x
                if visited[p]:
                    continue
                touches_bg = (
                    (x > 0 and visited[p - 1])
                    or (x + 1 < w and visited[p + 1])
                    or (y > 0 and visited[p - w])
                    or (y + 1 < h and visited[p + w])
                )
                if not touches_bg:
                    continue
                dist = math.sqrt(color_dist_sq(p))
                if dist < soft_hi:
                    ratio = max(0.0, min(1.0, (dist - tolerance * 0.65) / max(1.0, soft_hi - tolerance * 0.65)))
                    o = p * 4
                    new_a = int(round(buf[o + 3] * ratio))
                    buf[o + 3] = new_a
                    # De-contaminate key color spill on semi-transparent edge pixels
                    if 0 < new_a < 255 and ratio > 0.08:
                        inv = 1.0 - ratio
                        buf[o] = max(0, min(255, int(round((buf[o] - key_r * inv) / ratio))))
                        buf[o + 1] = max(0, min(255, int(round((buf[o + 1] - key_g * inv) / ratio))))
                        buf[o + 2] = max(0, min(255, int(round((buf[o + 2] - key_b * inv) / ratio))))

    # 4-edge completeness check: make sure opaque subject pixels never clip against frame borders
    alpha_threshold = 48
    margin_band = min(2, max(1, min(w, h) // 64))

    top_hits = sum(
        1
        for y in range(margin_band)
        for x in range(w)
        if buf[(y * w + x) * 4 + 3] >= alpha_threshold
    )
    bottom_hits = sum(
        1
        for y in range(h - margin_band, h)
        for x in range(w)
        if buf[(y * w + x) * 4 + 3] >= alpha_threshold
    )
    left_hits = sum(
        1
        for x in range(margin_band)
        for y in range(h)
        if buf[(y * w + x) * 4 + 3] >= alpha_threshold
    )
    right_hits = sum(
        1
        for x in range(w - margin_band, w)
        for y in range(h)
        if buf[(y * w + x) * 4 + 3] >= alpha_threshold
    )

    edge_ratios = {
        "top": round(top_hits / max(1, w * margin_band), 5),
        "bottom": round(bottom_hits / max(1, w * margin_band), 5),
        "left": round(left_hits / max(1, h * margin_band), 5),
        "right": round(right_hits / max(1, h * margin_band), 5),
    }
    clipped_edges = [edge for edge, ratio in edge_ratios.items() if ratio > max_border_touch_ratio]

    opaque_pixels = sum(1 for i in range(3, len(buf), 4) if buf[i] >= alpha_threshold)
    fg_coverage = round(opaque_pixels / max(1, w * h), 4)

    if fg_coverage < 0.01:
        return {
            "ok": False,
            "error": "EMPTY_CUTOUT",
            "message": "抠图后前景有效像素不足 1%，主体与背景色过于接近，请换用高反差纯色底板重生。",
            "edgeRatios": edge_ratios,
            "foregroundCoverage": fg_coverage,
        }

    if clipped_edges:
        return {
            "ok": False,
            "error": "EDGE_CLIPPED",
            "clippedEdges": clipped_edges,
            "message": f"装饰元素在 {', '.join(clipped_edges)} 边缘被画布截断（切图不完整），请调小主体画幅占比并增加四周 >=15% 留白后重生。",
            "edgeRatios": edge_ratios,
            "foregroundCoverage": fg_coverage,
        }

    encode_rgba_png(output_path, w, h, buf)
    return {
        "ok": True,
        "output": str(output_path),
        "dimensions": f"{w}x{h}",
        "clippedEdges": [],
        "edgeRatios": edge_ratios,
        "foregroundCoverage": fg_coverage,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract alpha cutout PNG and enforce 4-edge completeness.")
    parser.add_argument("--input", required=True, help="Raw studio-background source image")
    parser.add_argument("--output", required=True, help="Target alpha PNG cutout path")
    parser.add_argument("--tolerance", type=float, default=34.0)
    parser.add_argument("--feather", type=float, default=18.0)
    args = parser.parse_args()

    result = extract_and_verify(
        Path(args.input).resolve(),
        Path(args.output).resolve(),
        tolerance=args.tolerance,
        feather=args.feather,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result.get("ok") else 2


if __name__ == "__main__":
    sys.exit(main())
