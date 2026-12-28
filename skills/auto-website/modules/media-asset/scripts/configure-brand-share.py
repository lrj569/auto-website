#!/usr/bin/env python3
"""
Configure and strictly validate brand identity & Google/social sharing setup for Astro SaaS websites:
1. Brand Logo: public/logo.png (512x512 RGBA PNG) + public/logo.webp (128x128 WebP) rendered in SiteHeader & Footer.
2. Google Search & Browser Favicons + Apple/PWA Icons (strictly inside public/, never creating legacy app/):
   - public/favicon.ico (multi-size 16x16, 32x32, 48x48 ICO — Google Search 48px-multiple compliant)
   - public/favicon-32.ico (32x32 ICO)
   - public/favicon-48.ico (48x48 ICO)
   - public/favicon-96.ico (96x96 ICO)
   - public/apple-touch-icon.png (180x180 PNG)
   - public/icon-192.png (192x192 PNG)
   - public/icon-512.png (512x512 PNG)
3. Google / OpenGraph / Twitter Share Image:
   - public/share-img.png (exact 1200x630 optimized PNG)
4. Configuration & Metadata Verification:
   - public/site.webmanifest synced to brand name & description (zero stale template placeholder strings)
   - src/layouts/BaseLayout.astro <head> favicon links + full og:* & twitter:* meta tags
   - src/lib/site-structured-data.mjs Organization schema includes logo (512x512 /logo.png) & image (/share-img.png)
   - HomeView.tsx, GuideView.tsx, PricingView.tsx configure 1200x630 canonical HTTPS share-img.png & summary_large_image
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

sys.dont_write_bytecode = True

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_TEMPLATE_PUBLIC = (
    SCRIPT_DIR.parents[2]
    / "templates"
    / "nest-template-astro"
    / "public"
)

STALE_BRAND_PATTERNS = [
    re.compile(r"\bexample\.com\b", re.IGNORECASE),
    re.compile(r"\bmy-app\b", re.IGNORECASE),
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def resolve_plan_sources(project_root: Path) -> tuple[Path | None, Path | None]:
    logo_src: Path | None = None
    share_src: Path | None = None
    state_path = project_root / ".site-workspace" / "site-state.json"
    if not state_path.is_file():
        return None, None
    slug = read_json(state_path).get("slug", "")
    plan_path = project_root / ".site-workspace" / "media" / f"{slug}-media-plan.json"
    if not plan_path.is_file():
        return None, None
    plan = read_json(plan_path)
    for item in plan.get("media", []):
        out_final = str((item.get("output") or {}).get("final") or "").replace("\\", "/")
        out_raw = str((item.get("output") or {}).get("raw") or "")
        role = str(item.get("role") or "")
        raw_candidate = project_root / out_raw if out_raw else None
        if (role == "brand-logo" or out_final.endswith("public/logo.png")) and raw_candidate and raw_candidate.is_file():
            logo_src = raw_candidate
        if (role == "social-share" or out_final.endswith("public/share-img.png")) and raw_candidate and raw_candidate.is_file():
            share_src = raw_candidate
    return logo_src, share_src


def generate_logo_and_favicons(source_path: Path, public_dir: Path) -> dict:
    public_dir.mkdir(parents=True, exist_ok=True)
    with Image.open(source_path) as raw_img:
        rgba = raw_img.convert("RGBA")
        square_512 = ImageOps.fit(rgba, (512, 512), method=Image.Resampling.LANCZOS)

    logo_png = public_dir / "logo.png"
    logo_webp = public_dir / "logo.webp"
    square_512.save(logo_png, format="PNG", optimize=True)
    square_512.resize((128, 128), Image.Resampling.LANCZOS).save(
        logo_webp, format="WEBP", quality=90, method=6
    )

    # Multi-size root favicon.ico (16, 32, 48) + explicit Google 48px/96px ICOs
    favicon_ico = public_dir / "favicon.ico"
    square_512.save(favicon_ico, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])

    for sz in (32, 48, 96):
        ico_path = public_dir / f"favicon-{sz}.ico"
        square_512.resize((sz, sz), Image.Resampling.LANCZOS).save(
            ico_path, format="ICO", sizes=[(sz, sz)]
        )

    apple_icon = public_dir / "apple-touch-icon.png"
    icon_192 = public_dir / "icon-192.png"
    icon_512 = public_dir / "icon-512.png"
    square_512.resize((180, 180), Image.Resampling.LANCZOS).save(apple_icon, format="PNG", optimize=True)
    square_512.resize((192, 192), Image.Resampling.LANCZOS).save(icon_192, format="PNG", optimize=True)
    square_512.save(icon_512, format="PNG", optimize=True)

    return {
        "logoPng": str(logo_png),
        "logoWebp": str(logo_webp),
        "faviconIco": str(favicon_ico),
    }


def generate_share_image(source_path: Path, public_dir: Path, max_bytes: int = 450_000) -> dict:
    public_dir.mkdir(parents=True, exist_ok=True)
    with Image.open(source_path) as raw_img:
        rgb = raw_img.convert("RGB")
        fitted = ImageOps.fit(rgb, (1200, 630), method=Image.Resampling.LANCZOS)

    out_path = public_dir / "share-img.png"
    tmp_path = public_dir / "share-img.tmp.png"
    fitted.save(tmp_path, format="PNG", optimize=True)

    # Quantize cleanly to 256-color palette PNG if 24-bit PNG exceeds max_bytes while keeping exact 1200x630 PNG format
    if tmp_path.stat().st_size > max_bytes:
        quantized = fitted.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        quantized.save(tmp_path, format="PNG", optimize=True)

    tmp_path.replace(out_path)
    return {
        "shareImg": str(out_path),
        "bytes": out_path.stat().st_size,
        "dimensions": "1200x630",
    }


def configure_webmanifest(project_root: Path) -> None:
    site_cfg_path = project_root / "configs" / "generated-site.json"
    site_cfg = read_json(site_cfg_path) if site_cfg_path.is_file() else {}
    brand_name = str(site_cfg.get("name") or "AI Studio").strip()
    description = str(site_cfg.get("description") or f"{brand_name} online workspace.").strip()

    theme_color = "#090D16"
    bg_color = "#090D16"
    state_path = project_root / ".site-workspace" / "site-state.json"
    if state_path.is_file():
        slug = read_json(state_path).get("slug", "")
        ds_path = project_root / ".site-workspace" / "design" / f"{slug}-design-system.json"
        if ds_path.is_file():
            tokens = (read_json(ds_path).get("palette") or {}).get("tokens") or {}
            bg_color = str(tokens.get("background") or bg_color)
            theme_color = str(tokens.get("background") or theme_color)

    manifest = {
        "name": brand_name,
        "short_name": brand_name,
        "description": description,
        "start_url": "/",
        "display": "standalone",
        "background_color": bg_color,
        "theme_color": theme_color,
        "icons": [
            {
                "src": "/icon-192.png",
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": "/icon-512.png",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": "/icon-512.png",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "maskable",
            },
        ],
    }
    manifest_path = project_root / "public" / "site.webmanifest"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def patch_project_generate_icons_script(project_root: Path) -> None:
    icon_script = project_root / "scripts" / "generate-icons.py"
    if not icon_script.is_file():
        return
    src = icon_script.read_text(encoding="utf-8")
    if 'ROOT / "app"' not in src:
        return
    safe_script = '''"""Generate favicon and PWA icons inside public/ from public/logo.png (never creates legacy app/)."""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public" / "logo.png"
PUBLIC = ROOT / "public"


def main() -> None:
    if not SOURCE.exists():
        raise SystemExit(f"Missing source image: {SOURCE}")
    with Image.open(SOURCE) as img:
        square = ImageOps.fit(img.convert("RGBA"), (512, 512), method=Image.Resampling.LANCZOS)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    square.save(PUBLIC / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    for size in (32, 48, 96):
        square.resize((size, size), Image.Resampling.LANCZOS).save(
            PUBLIC / f"favicon-{size}.ico", format="ICO", sizes=[(size, size)]
        )
    square.resize((180, 180), Image.Resampling.LANCZOS).save(PUBLIC / "apple-touch-icon.png", format="PNG", optimize=True)
    square.resize((192, 192), Image.Resampling.LANCZOS).save(PUBLIC / "icon-192.png", format="PNG", optimize=True)
    square.save(PUBLIC / "icon-512.png", format="PNG", optimize=True)


if __name__ == "__main__":
    main()
'''
    icon_script.write_text(safe_script, encoding="utf-8")


def patch_structured_data_logo(project_root: Path) -> None:
    sd_path = project_root / "src" / "lib" / "site-structured-data.mjs"
    if not sd_path.is_file():
        return
    content = sd_path.read_text(encoding="utf-8")
    if "logo.png" in content:
        return
    target = """      {
        '@context': context,
        '@type': 'Organization',
        '@id': `${rootUrl}#organization`,
        name,
        url: rootUrl,
      },"""
    replacement = """      {
        '@context': context,
        '@type': 'Organization',
        '@id': `${rootUrl}#organization`,
        name,
        url: rootUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${cleanOrigin}/logo.png`,
          width: 512,
          height: 512,
        },
        image: `${cleanOrigin}/share-img.png`,
      },"""
    if target in content:
        sd_path.write_text(content.replace(target, replacement, 1), encoding="utf-8")


def patch_base_layout_head(project_root: Path) -> None:
    layout_path = project_root / "src" / "layouts" / "BaseLayout.astro"
    if not layout_path.is_file():
        return
    content = layout_path.read_text(encoding="utf-8")
    updated = content

    old_og_block = """    <meta property="og:image" content={image.url} />
    {image.width && <meta property="og:image:width" content={image.width} />}
    {image.height && <meta property="og:image:height" content={image.height} />}
    {image.type && <meta property="og:image:type" content={image.type} />}
    {image.alt && <meta property="og:image:alt" content={image.alt} />}
    {og.siteName && <meta property="og:site_name" content={og.siteName} />}
    {og.locale && <meta property="og:locale" content={og.locale} />}
    <meta name="twitter:card" content={twitter.card ?? 'summary_large_image'} />
    <meta name="twitter:title" content={twitter.title ?? title} />
    <meta name="twitter:description" content={twitter.description ?? description} />
    <meta name="twitter:image" content={twitterImage.url} />
    {twitterImage.alt && <meta name="twitter:image:alt" content={twitterImage.alt} />}"""

    new_og_block = """    <meta property="og:site_name" content={og.siteName ?? websiteConfig.site.name} />
    <meta property="og:locale" content={og.locale ?? 'en_US'} />
    <meta property="og:image" content={image.url} />
    <meta property="og:image:width" content={image.width ?? '1200'} />
    <meta property="og:image:height" content={image.height ?? '630'} />
    <meta property="og:image:type" content={image.type ?? 'image/png'} />
    <meta property="og:image:alt" content={image.alt ?? websiteConfig.site.name} />
    <meta name="twitter:card" content={twitter.card ?? 'summary_large_image'} />
    <meta name="twitter:title" content={twitter.title ?? title} />
    <meta name="twitter:description" content={twitter.description ?? description} />
    <meta name="twitter:image" content={twitterImage.url} />
    <meta name="twitter:image:alt" content={twitterImage.alt ?? image.alt ?? websiteConfig.site.name} />"""

    if old_og_block in updated:
        updated = updated.replace(old_og_block, new_og_block, 1)

    old_icon_block = """    <link rel="icon" href="/favicon-32.ico" sizes="32x32" />
    <link rel="icon" href="/favicon-48.ico" sizes="48x48" />
    <link rel="apple-touch-icon" href="/icon-192.png" />
    <link rel="manifest" href="/site.webmanifest" />"""

    new_icon_block = """    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" href="/favicon-32.ico" sizes="32x32" type="image/x-icon" />
    <link rel="icon" href="/favicon-48.ico" sizes="48x48" type="image/x-icon" />
    <link rel="icon" href="/favicon-96.ico" sizes="96x96" type="image/x-icon" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
    <link rel="manifest" href="/site.webmanifest" />"""

    if old_icon_block in updated:
        updated = updated.replace(old_icon_block, new_icon_block, 1)

    if updated != content:
        layout_path.write_text(updated, encoding="utf-8")


def verify_brand_and_share(project_root: Path, template_public_dir: Path | None = DEFAULT_TEMPLATE_PUBLIC) -> dict:
    errors: list[str] = []
    warnings: list[str] = []
    public_dir = project_root / "public"

    if (project_root / "app").exists():
        errors.append(
            "检测到遗留 app/ 目录（禁止由 generate-icons.py 生成 app/favicon.ico，所有图标必须位于 public/）"
        )

    expected_images = [
        ("logo.png", "PNG", (512, 512)),
        ("logo.webp", "WEBP", (128, 128)),
        ("favicon.ico", "ICO", None),
        ("favicon-32.ico", "ICO", (32, 32)),
        ("favicon-48.ico", "ICO", (48, 48)),
        ("favicon-96.ico", "ICO", (96, 96)),
        ("apple-touch-icon.png", "PNG", (180, 180)),
        ("icon-192.png", "PNG", (192, 192)),
        ("icon-512.png", "PNG", (512, 512)),
        ("share-img.png", "PNG", (1200, 630)),
    ]

    checked_files: dict[str, dict] = {}
    for filename, expected_fmt, expected_size in expected_images:
        fpath = public_dir / filename
        if not fpath.is_file() or fpath.stat().st_size == 0:
            errors.append(f"缺少品牌或分享图片文件: public/{filename}")
            continue
        try:
            with Image.open(fpath) as im:
                actual_fmt = (im.format or "").upper()
                actual_size = im.size
                ico_sizes = list(getattr(im, "info", {}).get("sizes", [])) if actual_fmt == "ICO" else []
        except Exception as exc:  # noqa: BLE001
            errors.append(f"无法解析图片 public/{filename}: {exc}")
            continue

        if actual_fmt != expected_fmt:
            errors.append(f"public/{filename} 格式错误: 期望 {expected_fmt}，实际 {actual_fmt}")
        if expected_size and actual_size != expected_size:
            errors.append(
                f"public/{filename} 像素尺寸不符合规范: 期望 {expected_size[0]}x{expected_size[1]}，实际 {actual_size[0]}x{actual_size[1]}"
            )
        if filename == "favicon.ico" and ico_sizes and (48, 48) not in ico_sizes and actual_size != (48, 48):
            errors.append("public/favicon.ico 未包含 Google 搜索要求的 48x48 图标尺寸")

        checked_files[filename] = {
            "bytes": fpath.stat().st_size,
            "format": actual_fmt,
            "size": f"{actual_size[0]}x{actual_size[1]}",
        }

    # Block unreplaced template default logo.png & share-img.png
    if template_public_dir and template_public_dir.is_dir():
        for critical_asset in ("logo.png", "share-img.png"):
            tpl_asset = template_public_dir / critical_asset
            proj_asset = public_dir / critical_asset
            if tpl_asset.is_file() and proj_asset.is_file():
                if sha256_file(tpl_asset) == sha256_file(proj_asset):
                    errors.append(
                        f"public/{critical_asset} 与内置模板默认占位文件 SHA-256 完全相同，未生成当前站点专属品牌资产！"
                    )

    # Verify site.webmanifest
    manifest_path = public_dir / "site.webmanifest"
    site_cfg_path = project_root / "configs" / "generated-site.json"
    expected_brand = read_json(site_cfg_path).get("name", "") if site_cfg_path.is_file() else ""
    canonical_url = (read_json(site_cfg_path).get("canonicalUrl", "") if site_cfg_path.is_file() else "").rstrip("/")

    if not manifest_path.is_file():
        errors.append("缺少 public/site.webmanifest")
    else:
        manifest_raw = manifest_path.read_text(encoding="utf-8")
        for pat in STALE_BRAND_PATTERNS:
            if pat.search(manifest_raw):
                errors.append(f"public/site.webmanifest 残留模板脏品牌信息 ({pat.pattern})")
        try:
            manifest_obj = json.loads(manifest_raw)
            if expected_brand and manifest_obj.get("name") != expected_brand:
                errors.append(
                    f"public/site.webmanifest name (\"{manifest_obj.get('name')}\") 与 generated-site.json (\"{expected_brand}\") 不一致"
                )
            icon_srcs = {i.get("src") for i in manifest_obj.get("icons", []) if isinstance(i, dict)}
            for req_icon in ("/icon-192.png", "/icon-512.png"):
                if req_icon not in icon_srcs:
                    errors.append(f"public/site.webmanifest icons 缺少 {req_icon}")
        except Exception as exc:  # noqa: BLE001
            errors.append(f"public/site.webmanifest JSON 解析失败: {exc}")

    # Verify BaseLayout.astro favicon & OpenGraph / Twitter Card head configuration
    layout_path = project_root / "src" / "layouts" / "BaseLayout.astro"
    if not layout_path.is_file():
        errors.append("缺少 src/layouts/BaseLayout.astro")
    else:
        layout_src = layout_path.read_text(encoding="utf-8")
        required_layout_tokens = [
            'href="/favicon.ico"',
            'href="/favicon-32.ico"',
            'href="/favicon-48.ico"',
            'href="/apple-touch-icon.png"',
            'href="/site.webmanifest"',
            'property="og:title"',
            'property="og:description"',
            'property="og:type"',
            'property="og:url"',
            'property="og:site_name"',
            'property="og:locale"',
            'property="og:image"',
            'property="og:image:width"',
            'property="og:image:height"',
            'property="og:image:type"',
            'property="og:image:alt"',
            'name="twitter:card"',
            'name="twitter:title"',
            'name="twitter:description"',
            'name="twitter:image"',
        ]
        for token in required_layout_tokens:
            if token not in layout_src:
                errors.append(f"BaseLayout.astro <head> 缺少图标或分享元数据标签: {token}")

    # Verify Organization JSON-LD logo & share image
    sd_path = project_root / "src" / "lib" / "site-structured-data.mjs"
    if sd_path.is_file():
        sd_src = sd_path.read_text(encoding="utf-8")
        if "/logo.png" not in sd_src:
            errors.append("src/lib/site-structured-data.mjs 的 Organization JSON-LD 未配置 /logo.png 品牌图标")

    # Verify SiteHeader.astro & Footer.tsx actually render the generated brand logo image
    for rel_comp in ("src/components/SiteHeader.astro", "components/Footer.tsx"):
        cpath = project_root / rel_comp
        if cpath.is_file():
            csrc = cpath.read_text(encoding="utf-8")
            if "/logo.webp" not in csrc and "/logo.png" not in csrc:
                errors.append(f"{rel_comp} 未挂载生成的品牌 Logo 图片 (/logo.webp 或 /logo.png)")

    # Verify canonical HTTPS social share configuration across Home, Guide, Pricing views
    if canonical_url and not canonical_url.startswith("https://"):
        errors.append(f"generated-site.json canonicalUrl 必须为正式 https:// 域名，当前为: {canonical_url}")

    view_files = [
        "src/components/page-views/home/HomeView.tsx",
        "src/components/page-views/guide/GuideView.tsx",
        "src/components/page-views/pricing/PricingView.tsx",
    ]
    for rel_view in view_files:
        vpath = project_root / rel_view
        if not vpath.is_file():
            errors.append(f"缺少页面元数据视图文件: {rel_view}")
            continue
        vsrc = vpath.read_text(encoding="utf-8")
        for req_field in ("openGraph", "twitter", "summary_large_image", "/share-img.png", "1200", "630"):
            if req_field not in vsrc:
                errors.append(f"{rel_view} 分享配置不完整，缺少关键字段: {req_field}")
        if re.search(r"http://localhost", vsrc, re.IGNORECASE):
            errors.append(f"{rel_view} 分享元数据中出现了 localhost 地址（必须使用正式 https 域名）")

    return {
        "ok": len(errors) == 0,
        "brandName": expected_brand,
        "canonicalUrl": canonical_url,
        "checkedAssets": checked_files,
        "errors": errors,
        "warnings": warnings,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Configure and validate brand logo, Google/PWA favicons, 1200x630 share image, and OG/Twitter metadata."
    )
    parser.add_argument("--project", required=True, help="Target Astro site root directory")
    parser.add_argument("--logo-source", default="", help="Optional raw logo image path (defaults to media plan brand-logo or public/logo.png)")
    parser.add_argument("--share-source", default="", help="Optional raw share image path (defaults to media plan social-share or public/share-img.png)")
    parser.add_argument("--template-public", default="", help="Optional template public/ directory for stale-hash detection")
    parser.add_argument("--apply", action="store_true", help="Generate/normalize icons, share-img.png, site.webmanifest, BaseLayout, and Organization logo")
    parser.add_argument("--verify", action="store_true", help="Run strict validation (enabled automatically after --apply)")
    parser.add_argument("--json", action="store_true", help="Print JSON output")
    args = parser.parse_args()

    project_root = Path(args.project).resolve()
    public_dir = project_root / "public"
    tpl_public = Path(args.template_public).resolve() if args.template_public else (
        DEFAULT_TEMPLATE_PUBLIC if DEFAULT_TEMPLATE_PUBLIC.is_dir() else None
    )

    if args.apply:
        plan_logo, plan_share = resolve_plan_sources(project_root)
        logo_src = Path(args.logo_source).resolve() if args.logo_source else (plan_logo or (public_dir / "logo.png"))
        share_src = Path(args.share_source).resolve() if args.share_source else (plan_share or (public_dir / "share-img.png"))

        if not logo_src.is_file():
            print(json.dumps({"ok": False, "errors": [f"未找到品牌 Logo 源图: {logo_src}"]}, ensure_ascii=False))
            return 1
        if not share_src.is_file():
            print(json.dumps({"ok": False, "errors": [f"未找到谷歌/社交分享源图: {share_src}"]}, ensure_ascii=False))
            return 1

        generate_logo_and_favicons(logo_src, public_dir)
        generate_share_image(share_src, public_dir)
        configure_webmanifest(project_root)
        patch_project_generate_icons_script(project_root)
        patch_structured_data_logo(project_root)
        patch_base_layout_head(project_root)

    report = verify_brand_and_share(project_root, template_public_dir=tpl_public)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        if report["ok"]:
            print(
                f"=== 品牌 Logo、Favicon 全尺寸图标组与 Google/OG 分享配置校验通过 ({report['brandName']} | {len(report['checkedAssets'])} 项图标/分享图已核验) ==="
            )
        else:
            print("=== 品牌图标与分享配置校验未通过 ===", file=sys.stderr)
            for err in report["errors"]:
                print(f"  [ERROR] {err}", file=sys.stderr)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
