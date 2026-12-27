import io
import json
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
STAGE_PATH = ROOT / "scripts" / "_new_candidates.json"
SEED_PATH = ROOT / "src" / "data" / "seedCatalog.js"
PROD_DIR = ROOT / "public" / "product-images"

PUBLIC_BASE = "https://cossmart-md-430021709180.europe-west2.run.app"
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

VALID_CATEGORIES = {
    "toys",
    "bakery",
    "dairy",
    "produce",
    "meat",
    "frozen",
    "pantry",
    "sweets",
    "snacks",
    "drinks",
    "household",
    "personal",
    "pets",
    "home",
    "electronics",
}
KNOWN_CHAINS = {
    "linella", "local", "slavena", "kaufland", "metro", "bonus", "fourchette",
    "casa_curata", "bucuria", "victoria", "primul", "cip", "prometeu", "jysk",
    "terminal", "briliant", "nr1", "fidesco", "velmart",
}
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
URL_RE = re.compile(r"^https://[^\s]+$")

PROD_DIR.mkdir(parents=True, exist_ok=True)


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
                    if len(data) > 200:
                        return data
                    raise RuntimeError(f"Too small ({len(data)} bytes)")
                raise RuntimeError(f"HTTP {resp.status}")
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(0.5 * (attempt + 1))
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
    if bw < w * 0.25 and bh < h * 0.25:
        return img
    pad = max(2, int(max(bw, bh) * pad_ratio))
    cx0 = max(0, bx0 - pad)
    cy0 = max(0, by0 - pad)
    cx1 = min(w, bx1 + pad)
    cy1 = min(h, by1 + pad)
    return img.crop((cx0, cy0, cx1, cy1))


def process_and_save(raw: bytes, out_path: Path, max_dim: int = 360) -> int:
    with Image.open(io.BytesIO(raw)) as im:
        im.load()
        rgb = to_white_rgb(im)
        rgb = trim_white_borders(rgb)
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        rgb.save(out_path, format="JPEG", quality=84, optimize=True, progressive=True)
    return out_path.stat().st_size


def _job(prod):
    pid = prod["id"]
    url = prod["sourceImageUrl"]
    out_path = PROD_DIR / f"{pid}.jpg"
    try:
        if out_path.exists() and out_path.stat().st_size >= 600:
            return pid, out_path.stat().st_size, None
        raw = download_bytes(url)
        size = process_and_save(raw, out_path, max_dim=360)
        if size < 400:
            out_path.unlink(missing_ok=True)
            raise RuntimeError(f"Output too small ({size} bytes)")
        return pid, size, None
    except Exception as exc:
        return pid, 0, str(exc)


def main():
    stage = json.loads(STAGE_PATH.read_text(encoding="utf-8"))
    new_now = stage["now"]
    existing_products = stage["existingProducts"]
    existing_offers = stage["existingOffers"]
    candidates = stage["newProducts"]
    candidate_offers = stage["newOffers"]

    print(f"Mirroring & trimming {len(candidates)} new product images (keeping {len(existing_products)} existing)...")

    ok_ids = set()
    failed = []
    total_bytes = 0

    with ThreadPoolExecutor(max_workers=14) as ex:
        for pid, size, err in ex.map(_job, candidates):
            if err:
                failed.append((pid, err))
            else:
                ok_ids.add(pid)
                total_bytes += size

    print(f"Downloaded/verified {len(ok_ids)}/{len(candidates)} new images ({total_bytes / 1024 / 1024:.2f} MB). Dropped {len(failed)}.")
    if failed:
        for pid, err in failed[:10]:
            print(f"  DROP {pid}: {err}", file=sys.stderr)

    # Build final validated product & offer lists
    final_products = list(existing_products)
    for p in candidates:
        if p["id"] not in ok_ids:
            continue
        clean = {k: v for k, v in p.items() if k != "sourceImageUrl"}
        clean["imageUrl"] = f"{PUBLIC_BASE}/product-images/{clean['id']}.jpg"
        clean["updatedAt"] = new_now
        final_products.append(clean)

    final_prod_ids = {p["id"] for p in final_products}
    final_offers = list(existing_offers) + [
        o for o in candidate_offers if o["productId"] in ok_ids
    ]

    # Strict Firestore schema validation gate
    seen_p = set()
    for p in final_products:
        assert p["id"] not in seen_p, f"Duplicate product id {p['id']}"
        seen_p.add(p["id"])
        assert ID_RE.match(p["id"]), f"Invalid product id {p['id']}"
        assert p["category"] in VALID_CATEGORIES, f"Invalid category {p['category']} on {p['id']}"
        assert p["nameRo"] and len(p["nameRo"]) <= 140
        assert p["nameRu"] and len(p["nameRu"]) <= 140
        assert p["nameEn"] and len(p["nameEn"]) <= 140
        assert p["unit"] and len(p["unit"]) <= 40
        assert URL_RE.match(p["imageUrl"]) and len(p["imageUrl"]) <= 1024
        assert "emoji" not in p, f"Emoji field on {p['id']}"
        local_file = PROD_DIR / f"{p['id']}.jpg"
        assert local_file.exists() and local_file.stat().st_size >= 400, f"Missing local image {local_file}"

    seen_o = set()
    offered_pids = set()
    for o in final_offers:
        assert o["id"] not in seen_o, f"Duplicate offer id {o['id']}"
        seen_o.add(o["id"])
        assert o["productId"] in final_prod_ids, f"Orphan offer {o['id']}"
        assert o["chainId"] in KNOWN_CHAINS, f"Unknown chain {o['chainId']}"
        assert o["id"] == f"{o['productId']}__{o['chainId']}__{o['city']}" and len(o["id"]) <= 140
        assert 0 < o["unitPrice"] <= 50000
        if o["cardRequired"]:
            assert 0 < o["cardUnitPrice"] <= o["unitPrice"]
        offered_pids.add(o["productId"])

    for p in final_products:
        assert p["id"] in offered_pids, f"Product without offers: {p['id']}"

    code = (
        f"const NOW = '{new_now}';\n\n"
        "export const CATALOG_VERSION = 4;\n\n"
        "export const SEED_PRODUCTS = [\n"
        + "\n".join(f"  {json.dumps(p, ensure_ascii=False)}," for p in final_products)
        + "\n];\n\n"
        "export const SEED_OFFERS = [\n"
        + "\n".join(f"  {json.dumps(o, ensure_ascii=False)}," for o in final_offers)
        + "\n];\n"
    )
    SEED_PATH.write_text(code, encoding="utf-8")
    STAGE_PATH.unlink(missing_ok=True)

    by_cat = {}
    for p in final_products:
        by_cat[p["category"]] = by_cat.get(p["category"], 0) + 1
    print("\n=== FINAL CATALOG V4 SUMMARY ===")
    print(f"Total verified products: {len(final_products)} (100% locally mirrored JPEG)")
    print(f"Total validated offers:  {len(final_offers)}")
    print("By category:", dict(sorted(by_cat.items(), key=lambda x: -x[1])))


if __name__ == "__main__":
    main()
