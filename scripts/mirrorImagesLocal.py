import io
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "src" / "data" / "seedCatalog.js"
CHAINS_PATH = ROOT / "src" / "data" / "chains.js"
PROD_DIR = ROOT / "public" / "product-images"
LOGO_DIR = ROOT / "public" / "store-logos"

PUBLIC_BASE = "https://cossmart-md-430021709180.europe-west2.run.app"
NEW_NOW = "2026-12-25T09:20:00.000Z"
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

PROD_DIR.mkdir(parents=True, exist_ok=True)
LOGO_DIR.mkdir(parents=True, exist_ok=True)


def download_bytes(url: str, retries: int = 2, timeout: int = 12) -> bytes:
    last_err = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": UA,
                    "Accept": "image/jpeg,image/png,image/webp,image/*,*/*;q=0.8",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    data = resp.read()
                    if len(data) > 100:
                        return data
                    raise RuntimeError(f"Empty response ({len(data)} bytes)")
                raise RuntimeError(f"HTTP {resp.status}")
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(0.6 * (attempt + 1))
    raise RuntimeError(f"Failed downloading {url}: {last_err}")


def to_white_rgb(img: Image.Image) -> Image.Image:
    if img.mode == "RGB":
        return img
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGB", rgba.size, (255, 255, 255))
        bg.paste(rgba, mask=rgba.split()[3])
        return bg
    return img.convert("RGB")


def trim_white_borders(img: Image.Image, threshold: int = 14, pad_ratio: float = 0.04) -> Image.Image:
    w, h = img.size
    if w < 20 or h < 20:
        return img
    bg = Image.new("RGB", img.size, (255, 255, 255))
    diff = ImageChops.difference(img, bg)
    gray = diff.convert("L")
    mask = gray.point(lambda p: 255 if p > threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img
    bx0, by0, bx1, by1 = bbox
    bw, bh = bx1 - bx0, by1 - by0
    # Avoid over-cropping if box is tiny (<25% of both dimensions)
    if bw < w * 0.25 and bh < h * 0.25:
        return img
    pad = max(2, int(max(bw, bh) * pad_ratio))
    cx0 = max(0, bx0 - pad)
    cy0 = max(0, by0 - pad)
    cx1 = min(w, bx1 + pad)
    cy1 = min(h, by1 + pad)
    return img.crop((cx0, cy0, cx1, cy1))


def process_and_save(raw: bytes, out_path: Path, max_dim: int, do_trim: bool = True) -> int:
    with Image.open(io.BytesIO(raw)) as im:
        im.load()
        rgb = to_white_rgb(im)
        if do_trim:
            rgb = trim_white_borders(rgb)
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        rgb.save(out_path, format="JPEG", quality=84, optimize=True, progressive=True)
    return out_path.stat().st_size


def parse_seed_catalog(text: str):
    products = []
    offers = []
    section = None
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("export const SEED_PRODUCTS"):
            section = "products"
            continue
        if s.startswith("export const SEED_OFFERS"):
            section = "offers"
            continue
        if s == "];":
            section = None
            continue
        if section in ("products", "offers") and s.startswith("{") and s.endswith("},"):
            obj = json.loads(s[:-1])
            if section == "products":
                products.append(obj)
            else:
                offers.append(obj)
    return products, offers


def parse_chain_logos(text: str):
    # Find each chain block id + logoUrl
    logos = []
    current_id = None
    for line in text.splitlines():
        m_id = re.search(r"id:\s*'([^']+)'", line)
        if m_id:
            current_id = m_id.group(1)
        m_logo = re.search(r"logoUrl:\s*'([^']+)'", line)
        if m_logo and current_id:
            url = m_logo.group(1).strip()
            if url.startswith("https://"):
                logos.append((current_id, url))
    return logos


def main():
    seed_text = SEED_PATH.read_text(encoding="utf-8")
    products, offers = parse_seed_catalog(seed_text)
    if not products:
        raise RuntimeError("No products parsed from seedCatalog.js")

    chains_text = CHAINS_PATH.read_text(encoding="utf-8")
    logos = parse_chain_logos(chains_text)
    print(f"Found {len(products)} products and {len(logos)} store logos to mirror & trim.")

    tasks = []
    with ThreadPoolExecutor(max_workers=12) as ex:
        for p in products:
            pid = p["id"]
            url = p["imageUrl"]
            out_path = PROD_DIR / f"{pid}.jpg"
            tasks.append(("product", pid, url, ex.submit(_job, url, out_path, 360, True)))
        for cid, url in logos:
            out_path = LOGO_DIR / f"{cid}.jpg"
            tasks.append(("logo", cid, url, ex.submit(_job, url, out_path, 128, False)))

        ok_prod = 0
        ok_logo = 0
        prod_bytes = 0
        logo_bytes = 0
        failures = []

        for kind, item_id, url, fut in tasks:
            try:
                size = fut.result()
                if size < 400:
                    raise RuntimeError(f"Output file too small ({size} bytes)")
                if kind == "product":
                    ok_prod += 1
                    prod_bytes += size
                else:
                    ok_logo += 1
                    logo_bytes += size
            except Exception as exc:
                failures.append((kind, item_id, url, str(exc)))

    if failures:
        print(f"FAILURES ({len(failures)}):", file=sys.stderr)
        for f in failures[:20]:
            print(" ", f, file=sys.stderr)
        sys.exit(1)

    # Assert all files exist
    assert ok_prod == len(products), f"Product count mismatch: {ok_prod} != {len(products)}"
    assert ok_logo == len(logos), f"Logo count mismatch: {ok_logo} != {len(logos)}"

    # Rewrite seedCatalog.js
    for p in products:
        p["imageUrl"] = f"{PUBLIC_BASE}/product-images/{p['id']}.jpg"
        p["updatedAt"] = NEW_NOW
    for o in offers:
        o["updatedAt"] = NEW_NOW

    new_seed = (
        f"const NOW = '{NEW_NOW}';\n\n"
        "export const CATALOG_VERSION = 3;\n\n"
        "export const SEED_PRODUCTS = [\n"
        + "\n".join(f"  {json.dumps(p, ensure_ascii=False)}," for p in products)
        + "\n];\n\n"
        "export const SEED_OFFERS = [\n"
        + "\n".join(f"  {json.dumps(o, ensure_ascii=False)}," for o in offers)
        + "\n];\n"
    )
    SEED_PATH.write_text(new_seed, encoding="utf-8")

    # Rewrite chains.js logoUrl entries to /store-logos/<chainId>.jpg
    new_chains_lines = []
    current_id = None
    logo_ids = {cid for cid, _ in logos}
    for line in chains_text.splitlines(keepends=True):
        m_id = re.search(r"id:\s*'([^']+)'", line)
        if m_id:
            current_id = m_id.group(1)
        if current_id in logo_ids and "logoUrl: 'https://" in line:
            line = re.sub(r"logoUrl:\s*'https://[^']+'", f"logoUrl: '/store-logos/{current_id}.jpg'", line)
        new_chains_lines.append(line)
    CHAINS_PATH.write_text("".join(new_chains_lines), encoding="utf-8")

    print(
        f"SUCCESS: {ok_prod}/{len(products)} products ({prod_bytes/1024/1024:.2f} MB), "
        f"{ok_logo}/{len(logos)} logos ({logo_bytes/1024:.1f} KB)"
    )
    print(f"Updated {SEED_PATH} (NOW={NEW_NOW}, CATALOG_VERSION=3) and {CHAINS_PATH}.")


def _job(url: str, out_path: Path, max_dim: int, do_trim: bool) -> int:
    raw = download_bytes(url)
    return process_and_save(raw, out_path, max_dim=max_dim, do_trim=do_trim)


if __name__ == "__main__":
    main()
