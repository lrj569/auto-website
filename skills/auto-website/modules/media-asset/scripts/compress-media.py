#!/usr/bin/env python3
"""
Bundled cross-platform media delivery compressor:
1. Standard images -> perceptual high-quality WebP via FFmpeg libwebp.
2. Decorative cutouts (role="decorative-cutout") -> exact-alpha-preserving lossless WebP (or PNG) after running 4-edge completeness verification.
3. Videos -> web-ready H.264 MP4 (-movflags +faststart, yuv420p, 0.4s tail audio fade-out) + automatic first-frame WebP poster.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
SCRIPT_DIR = Path(__file__).resolve().parent


def run_cutout_check(raw_path: Path, cutout_path: Path) -> dict:
    spec = importlib.util.spec_from_file_location(
        "extract_decorative_png", SCRIPT_DIR / "extract-decorative-png.py"
    )
    if spec is None or spec.loader is None:
        raise RuntimeError("Unable to load extract-decorative-png.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.extract_and_verify(raw_path, cutout_path)


def run_cmd(cmd: list[str]) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "ffmpeg command failed").strip()[-2000:]
        raise RuntimeError(detail)
    return proc


def probe_media(media_path: Path) -> dict:
    proc = run_cmd(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration:stream=index,codec_type,codec_name,width,height,pix_fmt",
            "-of",
            "json",
            str(media_path),
        ]
    )
    return json.loads(proc.stdout)


def compress_standard_image(raw_path: Path, final_path: Path, quality: int = 84) -> dict:
    final_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = final_path.with_suffix(".tmp" + final_path.suffix)
    if final_path.suffix.lower() == ".webp":
        run_cmd(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(raw_path),
                "-frames:v",
                "1",
                "-c:v",
                "libwebp",
                "-compression_level",
                "6",
                "-q:v",
                str(quality),
                str(tmp_path),
            ]
        )
    else:
        shutil.copyfile(raw_path, tmp_path)
    tmp_path.replace(final_path)
    return {
        "beforeBytes": raw_path.stat().st_size,
        "afterBytes": final_path.stat().st_size,
        "final": str(final_path),
    }


def compress_decorative_cutout(raw_path: Path, cutout_path: Path, final_path: Path) -> dict:
    cutout_report = run_cutout_check(raw_path, cutout_path)
    if not cutout_report.get("ok"):
        raise RuntimeError(f"Decorative cutout rejected ({cutout_report.get('error')}): {cutout_report.get('message')}")

    final_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = final_path.with_suffix(".tmp" + final_path.suffix)
    if final_path.suffix.lower() == ".webp":
        run_cmd(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(cutout_path),
                "-frames:v",
                "1",
                "-c:v",
                "libwebp",
                "-lossless",
                "1",
                "-compression_level",
                "6",
                str(tmp_path),
            ]
        )
    else:
        shutil.copyfile(cutout_path, tmp_path)
    tmp_path.replace(final_path)
    return {
        "beforeBytes": raw_path.stat().st_size,
        "afterBytes": final_path.stat().st_size,
        "final": str(final_path),
        "cutout": cutout_report,
    }


def compress_video_with_poster(
    raw_path: Path,
    final_path: Path,
    poster_path: Path,
    crf: int = 22,
    require_audio: bool = True,
) -> dict:
    info = probe_media(raw_path)
    streams = info.get("streams") or []
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    if require_audio and not has_audio:
        raise RuntimeError(
            f"MISSING_AUDIO_STREAM: 视频文件 {raw_path.name} 不包含有效音轨！本体系严禁交付无声视频，请检查视频 Prompt 的声音描述并重新生成有声成片。"
        )
    duration = float((info.get("format") or {}).get("duration") or 10.0)

    final_path.parent.mkdir(parents=True, exist_ok=True)
    poster_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_video = final_path.with_suffix(".tmp.mp4")
    tmp_poster = poster_path.with_suffix(".tmp.webp")

    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(raw_path),
        "-map",
        "0:v:0",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        str(crf),
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
    ]
    if has_audio:
        fade_start = max(0.0, round(duration - 0.45, 2))
        cmd += [
            "-map",
            "0:a:0?",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-af",
            f"afade=t=out:st={fade_start}:d=0.4",
        ]
    else:
        cmd += ["-an"]

    cmd.append(str(tmp_video))
    run_cmd(cmd)

    # Extract crisp first-frame WebP poster
    run_cmd(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(tmp_video),
            "-frames:v",
            "1",
            "-c:v",
            "libwebp",
            "-compression_level",
            "6",
            "-q:v",
            "82",
            str(tmp_poster),
        ]
    )

    tmp_video.replace(final_path)
    tmp_poster.replace(poster_path)
    return {
        "beforeBytes": raw_path.stat().st_size,
        "afterBytes": final_path.stat().st_size,
        "posterBytes": poster_path.stat().st_size,
        "final": str(final_path),
        "poster": str(poster_path),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Compress raw generated assets into public/media WebP & MP4+Poster.")
    parser.add_argument("--project", required=True, help="Target website root directory")
    parser.add_argument("--plan", default="", help="Optional explicit media plan JSON path")
    parser.add_argument("--ids", default="", help="Optional comma-separated slot IDs")
    args = parser.parse_args()

    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        print(json.dumps({"ok": False, "error": "Missing ffmpeg/ffprobe in PATH"}, indent=2))
        return 1

    project_root = Path(args.project).resolve()
    if args.plan:
        plan_path = Path(args.plan).resolve()
    else:
        state = json.loads((project_root / ".site-workspace" / "site-state.json").read_text(encoding="utf-8"))
        plan_path = project_root / ".site-workspace" / "media" / f"{state['slug']}-media-plan.json"

    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    filter_ids = {s.strip() for s in args.ids.split(",") if s.strip()} if args.ids else None

    deliveries = []
    for entry in plan.get("media", []):
        slot_id = entry["id"]
        if filter_ids and slot_id not in filter_ids:
            continue
        raw_path = project_root / entry["output"]["raw"]
        final_path = project_root / entry["output"]["final"]
        if not raw_path.is_file():
            raise RuntimeError(f"[{slot_id}] Raw asset not found: {raw_path}")

        if entry["type"] == "video":
            poster_path = project_root / entry["output"]["poster"]
            report = compress_video_with_poster(raw_path, final_path, poster_path)
        elif entry.get("role") == "decorative-cutout":
            cutout_path = project_root / entry["output"]["cutout"]
            report = compress_decorative_cutout(raw_path, cutout_path, final_path)
        else:
            report = compress_standard_image(raw_path, final_path)

        deliveries.append({"id": slot_id, "type": entry["type"], "role": entry.get("role", "standard"), **report})

    print(json.dumps({"ok": True, "deliveredCount": len(deliveries), "deliveries": deliveries}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
