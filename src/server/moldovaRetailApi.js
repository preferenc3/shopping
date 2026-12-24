/**
 * Typed-style ESM client for open, unauthenticated public catalog & flyer endpoints in Moldova.
 * Sources (all public HTTP 200 endpoints verified without bypassing any bot check):
 *  - stores-api.zakaz.md (METRO Moldova & Bonus Supermarket — studio product photos + MDL prices)
 *  - mooldo.com/api/search (Moldovan weekly flyer deals + official chain logos)
 *  - bucuria.md/catalog (Official Bucuria confectionery product photos)
 *  - jysk.md/ro/search.html (Official JYSK Moldova product photos + MDL prices)
 *  - maximum.md/ro/search (Official Maximum Moldova product photos + MDL prices)
 */

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

export const ZAKAZ_STORES = {
  balti: [
    { id: '48415603', chainId: 'metro', name: 'METRO Bălți' },
    { id: '484266099', chainId: 'bonus', name: 'Bonus Bălți' },
  ],
  chisinau: [
    { id: '48415602', chainId: 'metro', name: 'METRO Dacia Chișinău' },
    { id: '484266118', chainId: 'bonus', name: 'Bonus Cuza Vodă Chișinău' },
  ],
};

const SHOP_TITLE_TO_CHAIN_ID = [
  ['linella', 'linella'],
  ['local', 'local'],
  ['slavena', 'slavena'],
  ['kaufland', 'kaufland'],
  ['metro', 'metro'],
  ['bonus', 'bonus'],
  ['fourchette', 'fourchette'],
  ['casa curat', 'casa_curata'],
  ['casa curată', 'casa_curata'],
  ['bucuria', 'bucuria'],
  ['victoria', 'victoria'],
  ['primul', 'primul'],
  ['cip', 'cip'],
  ['prometeu', 'prometeu'],
  ['jysk', 'jysk'],
  ['terminal', 'terminal'],
  ['briliant', 'briliant'],
  ['nr1', 'nr1'],
  ['nr.1', 'nr1'],
  ['nr 1', 'nr1'],
  ['fidesco', 'fidesco'],
  ['velmart', 'velmart'],
];

export function mapShopTitleToChainId(shopTitle) {
  const s = String(shopTitle || '').toLowerCase();
  for (const [needle, id] of SHOP_TITLE_TO_CHAIN_ID) {
    if (s.includes(needle)) return id;
  }
  return null;
}

const cache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

function getCached(key) {
  const hit = cache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.value;
  return null;
}

function setCached(key, value, ttl = CACHE_TTL_MS) {
  if (cache.size > 400) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttl });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        'User-Agent': USER_AGENT,
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchZakazStore(storeId, query, lang = 'ro') {
  const q = String(query || '').trim();
  if (!q) return [];
  const cacheKey = `zakaz:${storeId}:${lang}:${q.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const chainId = String(storeId).startsWith('484266') ? 'bonus' : 'metro';
  const sourceName = chainId === 'bonus' ? 'Bonus' : 'METRO';

  try {
    const url = `https://stores-api.zakaz.md/stores/${encodeURIComponent(storeId)}/products/search/?q=${encodeURIComponent(q)}`;
    const resp = await fetchWithTimeout(url, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': lang === 'ru' ? 'ru' : 'ro',
      },
    });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    const items = Array.isArray(data?.results) ? data.results : [];
    const normalized = items
      .filter((p) => p?.title && (p?.img?.s350x350 || p?.img?.s200x200))
      .map((p) => {
        const priceMdl = Number.isFinite(p.price) ? Math.round(p.price) / 100 : 0;
        const unitLabel = p.volume
          ? `${p.volume >= 1000 ? `${+(p.volume / 1000).toFixed(2)} L` : `${p.volume} ml`}`
          : p.weight
            ? `${p.weight >= 1000 ? `${+(p.weight / 1000).toFixed(2)} kg` : `${p.weight} g`}`
            : p.unit === 'kg'
              ? '1 kg'
              : '1 buc';
        return {
          id: `zakaz_${storeId}_${p.ean || Math.random().toString(36).slice(2, 8)}`,
          source: 'zakaz',
          chainId,
          shopTitle: sourceName,
          title: String(p.title).trim(),
          brand: p.producer?.trademark || '',
          unit: unitLabel,
          ean: p.ean || '',
          priceMdl,
          oldPriceMdl: null,
          imageUrl: p.img?.s350x350 || p.img?.s200x200 || '',
          imageLargeUrl: p.img?.s1350x1350 || p.img?.s350x350 || '',
          dealUrl: p.web_url || '',
        };
      });
    setCached(cacheKey, normalized);
    return normalized;
  } catch {
    return [];
  }
}

export async function searchMooldoDeals(query, lang = 'ro') {
  const q = String(query || '').trim();
  if (!q) return { products: [], shops: [] };
  const safeLang = lang === 'ru' ? 'ru' : lang === 'en' ? 'en' : 'ro';
  const cacheKey = `mooldo:${safeLang}:${q.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const url = `https://mooldo.com/api/search?q=${encodeURIComponent(q)}&language=${safeLang}&country=md`;
    const resp = await fetchWithTimeout(url, {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return { products: [], shops: [] };
    const data = await resp.json().catch(() => null);
    const results = Array.isArray(data?.results) ? data.results : [];

    const products = [];
    const shops = [];
    for (const r of results) {
      if (r?.type === 'shop' && r?.title) {
        shops.push({
          title: String(r.title).trim(),
          chainId: mapShopTitleToChainId(r.title),
          logoUrl: typeof r.image === 'string' && r.image.startsWith('https://') ? r.image : '',
          url: r.url || '',
        });
      } else if (r?.type === 'product' && r?.title && r?.image) {
        const newPrice = Number(String(r.new_price || '').replace(',', '.'));
        const oldPrice = Number(String(r.old_price || '').replace(',', '.'));
        products.push({
          id: `mooldo_${String(r.url || r.title).slice(-18).replace(/[^a-zA-Z0-9]/g, '')}`,
          source: 'mooldo',
          chainId: mapShopTitleToChainId(r.shop_title),
          shopTitle: String(r.shop_title || 'Catalog').trim(),
          title: String(r.title).trim(),
          brand: '',
          unit: '',
          ean: '',
          priceMdl: Number.isFinite(newPrice) && newPrice > 0 ? newPrice : 0,
          oldPriceMdl: Number.isFinite(oldPrice) && oldPrice > newPrice ? oldPrice : null,
          imageUrl: String(r.image),
          imageLargeUrl: String(r.image),
          dealUrl: r.url || '',
          catalogUrl: r.catalog_url || '',
        });
      }
    }

    const out = { products, shops };
    setCached(cacheKey, out);
    return out;
  } catch {
    return { products: [], shops: [] };
  }
}

export async function getBucuriaCatalog() {
  const cacheKey = 'bucuria:catalog';
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const resp = await fetchWithTimeout('https://bucuria.md/catalog', {
      headers: { Accept: 'text/html' },
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const cards = html.split('class="card-product"').slice(1);
    const products = [];
    const seen = new Set();

    for (const card of cards) {
      const linkMatch = card.match(/href="(\/product\/[^"]+)"/);
      const imgMatch = card.match(/<img[^>]+src="(\/photos\/[^"]+)"/);
      const titleMatch = card.match(/class="product-title[^"]*"[^>]*>([^<]+)</);
      if (!imgMatch || !titleMatch) continue;
      const imageUrl = `https://bucuria.md${imgMatch[1]}`;
      if (seen.has(imageUrl)) continue;
      seen.add(imageUrl);
      products.push({
        id: `bucuria_${(linkMatch?.[1] || titleMatch[1]).replace(/[^a-zA-Z0-9_-]/g, '').slice(-24)}`,
        source: 'bucuria',
        chainId: 'bucuria',
        shopTitle: 'Bucuria',
        title: decodeHtmlEntities(titleMatch[1]),
        brand: 'Bucuria',
        unit: '',
        ean: '',
        priceMdl: 0,
        oldPriceMdl: null,
        imageUrl,
        imageLargeUrl: imageUrl,
        dealUrl: linkMatch ? `https://bucuria.md${linkMatch[1]}` : 'https://bucuria.md/catalog',
      });
    }

    setCached(cacheKey, products, 6 * 60 * 60 * 1000);
    return products;
  } catch {
    return [];
  }
}

export async function searchBucuriaCatalog(query) {
  const items = await getBucuriaCatalog();
  const q = String(query || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter((p) => p.title.toLowerCase().includes(q));
}

export async function searchJyskMoldova(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const cacheKey = `jysk:${q.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const url = `https://jysk.md/ro/search.html?terms=${encodeURIComponent(q)}`;
    const resp = await fetchWithTimeout(url, {
      headers: { Accept: 'text/html' },
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const out = [];
    const seen = new Set();

    // Parse product blocks containing /frontend/web/uploads/product/
    const re = /<img[^>]+(?:data-src|src)="((?:https?:\/\/jysk\.md)?\/frontend\/web\/uploads\/product\/[^"]+\.(?:jpg|jpeg|webp|png))"[^>]*alt="([^"]*)"/gi;
    let m;
    while ((m = re.exec(html)) !== null && out.length < 20) {
      let imgUrl = m[1];
      if (imgUrl.startsWith('/')) imgUrl = `https://jysk.md${imgUrl}`;
      imgUrl = encodeURI(decodeURI(imgUrl));
      const title = decodeHtmlEntities(m[2]);
      if (!title || seen.has(imgUrl)) continue;
      seen.add(imgUrl);

      const snippet = html.slice(m.index, m.index + 900);
      const priceMatch = snippet.match(/(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)\s*MDL/i);
      const priceMdl = priceMatch
        ? Number(priceMatch[1].replace(/\s+/g, '').replace(',', '.'))
        : 0;
      out.push({
        id: `jysk_${imgUrl.replace(/[^a-zA-Z0-9]/g, '').slice(-20)}`,
        source: 'jysk',
        chainId: 'jysk',
        shopTitle: 'JYSK',
        title,
        brand: 'JYSK',
        unit: '',
        ean: '',
        priceMdl: Number.isFinite(priceMdl) ? priceMdl : 0,
        oldPriceMdl: null,
        imageUrl: imgUrl,
        imageLargeUrl: imgUrl,
        dealUrl: url,
      });
    }

    setCached(cacheKey, out);
    return out;
  } catch {
    return [];
  }
}

export async function searchMaximumMoldova(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const cacheKey = `maximum:${q.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const url = `https://maximum.md/ro/search?query=${encodeURIComponent(q)}`;
    const resp = await fetchWithTimeout(url, {
      headers: { Accept: 'text/html' },
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const out = [];
    const seen = new Set();

    const re = /<img[^>]+(?:data-src|src)="(https:\/\/i\.simpalsmedia\.com\/thumbor\/[^"]+\.(?:jpg|jpeg|webp|png))"[^>]*alt="([^"]*)"/gi;
    let m;
    while ((m = re.exec(html)) !== null && out.length < 20) {
      let imgUrl = m[1].replace('/thumbor/239x0/', '/thumbor/500x0/').replace('/thumbor/250x0/', '/thumbor/500x0/');
      const title = decodeHtmlEntities(m[2]);
      if (!title || seen.has(imgUrl)) continue;
      seen.add(imgUrl);

      const snippet = html.slice(m.index, m.index + 900);
      const priceMatch = snippet.match(/(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)\s*(?:lei|MDL)/i);
      const priceMdl = priceMatch
        ? Number(priceMatch[1].replace(/\s+/g, '').replace(',', '.'))
        : 0;
      out.push({
        id: `maximum_${imgUrl.replace(/[^a-zA-Z0-9]/g, '').slice(-20)}`,
        source: 'maximum',
        chainId: 'terminal',
        shopTitle: 'Maximum',
        title,
        brand: '',
        unit: '',
        ean: '',
        priceMdl: Number.isFinite(priceMdl) ? priceMdl : 0,
        oldPriceMdl: null,
        imageUrl: imgUrl,
        imageLargeUrl: imgUrl,
        dealUrl: url,
      });
    }

    setCached(cacheKey, out);
    return out;
  } catch {
    return [];
  }
}

export async function searchLiveMoldovaCatalog({ query, city = 'balti', lang = 'ro' }) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const safeCity = city === 'chisinau' ? 'chisinau' : 'balti';
  const zakazStores = ZAKAZ_STORES[safeCity];

  const [metroRes, bonusRes, mooldoRes] = await Promise.all([
    searchZakazStore(zakazStores[0].id, q, lang),
    searchZakazStore(zakazStores[1].id, q, lang),
    searchMooldoDeals(q, lang),
  ]);

  // Interleave real studio results from METRO/Bonus with live flyer deals from Mooldo
  const combined = [];
  const seenUrls = new Set();
  const pushUnique = (item) => {
    if (!item?.imageUrl || seenUrls.has(item.imageUrl)) return;
    seenUrls.add(item.imageUrl);
    combined.push(item);
  };

  for (let i = 0; i < Math.max(mooldoRes.products.length, metroRes.length, bonusRes.length); i++) {
    if (mooldoRes.products[i]) pushUnique(mooldoRes.products[i]);
    if (metroRes[i]) pushUnique(metroRes[i]);
    if (bonusRes[i]) pushUnique(bonusRes[i]);
    if (combined.length >= 24) break;
  }

  return combined.slice(0, 24);
}
