#!/usr/bin/env python3
"""
Builds compact labeled Vision QC contact sheets + ffprobe audio loudness telemetry
so an agent can inspect 40+ images and 16+ video 3-frame arcs in 2-3 single reads
instead of 70+ sequential image tool calls.
"""
import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def probe_audio_db(video_path: Path) -> dict:
    try:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-nostats",
                "-i",
                str(video_path),
                "-af",
                "volumedetect",
                "-vn",
                "-sn",
                "-dn",
                "-f",
                "null",
                "NUL" if os.name == "nt" else "/dev/null",
            ],
            capture_output=True,
            text=True,
            timeout=25,
        )
        stderr = proc.stderr or ""
        mean_m = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", stderr)
        max_m = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", stderr)
        if not mean_m and not max_m:
            return {"hasAudio": False, "meanDb": None, "maxDb": None, "flag": "NO_AUDIO"}
        mean_db = float(mean_m.group(1)) if mean_m else -91.0
        max_db = float(max_m.group(1)) if max_m else -91.0
        quiet = mean_db < -42.0 or max_db < -28.0
        return {
            "hasAudio": True,
            "meanDb": round(mean_db, 1),
            "maxDb": round(max_db, 1),
            "flag": "TOO_QUIET" if quiet else "OK",
        }
    except Exception as exc:
        return {"hasAudio": False, "meanDb": None, "maxDb": None, "flag": f"ERR:{exc}"}


def fit_thumb(img: Image.Image, max_w: int, max_h: int) -> Image.Image:
    im = img.convert("RGBA")
    bg = Image.new("RGBA", im.size, (20, 22, 30, 255))
    merged = Image.alpha_composite(bg, im).convert("RGB")
    merged.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (max_w, max_h), (15, 17, 23))
    ox = (max_w - merged.width) // 2
    oy = (max_h - merged.height) // 2
    canvas.paste(merged, (ox, oy))
    return canvas


def build_sheets(project_dir: Path) -> dict:
    state_path = project_dir / ".site-workspace" / "site-state.json"
    slug = json.loads(state_path.read_text(encoding="utf-8")).get("slug")
    plan_path = project_dir / ".site-workspace" / "media" / f"{slug}-media-plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    frames_dir = project_dir / ".site-workspace" / "media" / "review-frames"
    sheets_dir = project_dir / ".site-workspace" / "media" / "qc-sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)
    font = ImageFont.load_default()

    # 1. Video contact sheets (up to 8 videos per sheet, 3 frames + audio telemetry per row)
    videos = [m for m in plan.get("media", []) if m.get("type") == "video"]
    video_sheets = []
    audio_summary = []
    chunk_size = 8
    thumb_w, thumb_h = 360, 204
    row_h = thumb_h + 34
    sheet_w = thumb_w * 3 + 48

    for s_idx in range(0, len(videos), chunk_size):
        chunk = videos[s_idx : s_idx + chunk_size]
        sheet_h = len(chunk) * row_h + 24
        sheet = Image.new("RGB", (sheet_w, sheet_h), (11, 12, 16))
        draw = ImageDraw.Draw(sheet)

        for r_idx, vid in enumerate(chunk):
            vid_id = vid["id"]
            raw_path = project_dir / vid["output"]["raw"]
            aud = probe_audio_db(raw_path) if raw_path.exists() else {"hasAudio": False, "meanDb": None, "maxDb": None, "flag": "MISSING"}
            audio_summary.append({"id": vid_id, **aud})

            y0 = 12 + r_idx * row_h
            badge_color = (239, 68, 68) if aud["flag"] != "OK" else (59, 130, 246)
            label = f"[{vid_id}] ({vid.get('request', {}).get('aspect_ratio', '16:9')}) | audio={aud['flag']} mean={aud['meanDb']}dB max={aud['maxDb']}dB"
            draw.text((14, y0 + 4), label, fill=badge_color if aud["flag"] != "OK" else (241, 245, 249), font=font)

            for c_idx, ts in enumerate(["0.5", "5.0", "9.5"]):
                f_path = frames_dir / f"{vid_id}-{ts}s.jpg"
                x0 = 12 + c_idx * (thumb_w + 12)
                if f_path.exists():
                    with Image.open(f_path) as im:
                        sheet.paste(fit_thumb(im, thumb_w, thumb_h), (x0, y0 + 24))
                    draw.rectangle([x0, y0 + 24, x0 + 48, y0 + 42], fill=(0, 0, 0))
                    draw.text((x0 + 5, y0 + 27), f"{ts}s", fill=(245, 158, 11), font=font)

        out_file = sheets_dir / f"videos-qc-sheet-{s_idx // chunk_size + 1}.jpg"
        sheet.save(out_file, quality=88)
        video_sheets.append(str(out_file))

    # 2. Image & cutout contact sheets (4 columns, up to 16 images per sheet)
    images = [m for m in plan.get("media", []) if m.get("type") == "image"]
    image_sheets = []
    cols = 4
    img_chunk = 16
    cell_w, cell_h = 300, 225
    cell_row_h = cell_h + 30
    img_sheet_w = cols * (cell_w + 12) + 12

    for s_idx in range(0, len(images), img_chunk):
        chunk = images[s_idx : s_idx + img_chunk]
        rows = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGB", (img_sheet_w, rows * cell_row_h + 16), (11, 12, 16))
        draw = ImageDraw.Draw(sheet)

        for idx, item in enumerate(chunk):
            r, c = divmod(idx, cols)
            x0 = 12 + c * (cell_w + 12)
            y0 = 10 + r * cell_row_h
            raw_path = project_dir / item["output"]["raw"]
            if item.get("role") == "decorative-cutout":
                final_candidate = project_dir / item["output"].get("final", "")
                if final_candidate.exists():
                    raw_path = final_candidate
            label = f"{item['id']} ({item.get('request', {}).get('aspect_ratio', '')})"
            draw.text((x0 + 2, y0 + 4), label[:42], fill=(241, 245, 249), font=font)
            if raw_path.exists():
                with Image.open(raw_path) as im:
                    sheet.paste(fit_thumb(im, cell_w, cell_h), (x0, y0 + 22))

        out_file = sheets_dir / f"images-qc-sheet-{s_idx // img_chunk + 1}.jpg"
        sheet.save(out_file, quality=88)
        image_sheets.append(str(out_file))

    flagged_audio = [a for a in audio_summary if a["flag"] != "OK"]
    return {
        "ok": True,
        "videoSheets": video_sheets,
        "imageSheets": image_sheets,
        "flaggedAudio": flagged_audio,
        "audioSummary": audio_summary,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", required=True)
    args = parser.parse_args()
    result = build_sheets(Path(args.project).resolve())
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
