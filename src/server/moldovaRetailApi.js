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

export const JYSK_CATEGORIES = [
  'perne-din-spum-cu-memorie-53',
  'prosoape-98',
  'cutie-depozitare-169',
  'lenjerii-de-pat-30',
  'cuverturi-19',
  'cear-afuri-4',
  'oglinzi-241',
  'becuri-i-baterii-226',
  'zilnic-pre-mic-407',
];

function safeEncodeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    return encodeURI(decodeURI(s));
  } catch {
    return encodeURI(s);
  }
}

export async function fetchZakazCategoryProducts(storeId, categoryId, page = 1, perPage = 40, lang = 'ro') {
  const cacheKey = `zakazcat:${storeId}:${categoryId}:${page}:${perPage}:${lang}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const chainId = String(storeId).startsWith('484266') ? 'bonus' : 'metro';
  const sourceName = chainId === 'bonus' ? 'Bonus' : 'METRO';

  try {
    const url = `https://stores-api.zakaz.md/stores/${encodeURIComponent(storeId)}/categories/${encodeURIComponent(categoryId)}/products/?page=${page}&per_page=${perPage}`;
    const resp = await fetchWithTimeout(
      url,
      {
        headers: {
          Accept: 'application/json',
          'Accept-Language': lang === 'ru' ? 'ru' : 'ro',
        },
      },
      12000
    );
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    const items = Array.isArray(data?.results) ? data.results : [];
    const normalized = items
      .filter((p) => p?.title && (p?.img?.s350x350 || p?.img?.s200x200))
      .map((p) => {
        const priceMdl = Number.isFinite(p.price) ? Math.round(p.price) / 100 : 0;
        const oldPriceRaw = p.discount?.old_price;
        const oldPriceMdl =
          Number.isFinite(oldPriceRaw) && oldPriceRaw > p.price ? Math.round(oldPriceRaw) / 100 : null;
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
          ean: String(p.ean || '').trim(),
          priceMdl,
          oldPriceMdl,
          imageUrl: safeEncodeUrl(p.img?.s350x350 || p.img?.s200x200 || ''),
          imageLargeUrl: safeEncodeUrl(p.img?.s1350x1350 || p.img?.s350x350 || ''),
          dealUrl: p.web_url || '',
        };
      });
    setCached(cacheKey, normalized, 6 * 60 * 60 * 1000);
    return normalized;
  } catch {
    return [];
  }
}

export async function getBucuriaCatalog(maxPages = 5) {
  const pages = Math.max(1, Math.min(10, Number(maxPages) || 1));
  const cacheKey = `bucuria:catalog:${pages}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const products = [];
    const seen = new Set();
    const pageNumbers = Array.from({ length: pages }, (_, i) => i + 1);
    const htmlList = await Promise.all(
      pageNumbers.map(async (page) => {
        const url = page === 1 ? 'https://bucuria.md/catalog' : `https://bucuria.md/catalog?page=${page}`;
        try {
          const resp = await fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 10000);
          return resp.ok ? await resp.text() : '';
        } catch {
          return '';
        }
      })
    );

    for (const html of htmlList) {
      if (!html) continue;
      const cards = html.split('class="card-product"').slice(1);
      for (const card of cards) {
        const linkMatch = card.match(/href="(\/product\/[^"]+)"/);
        const imgMatch = card.match(/<img[^>]+src="(\/photos\/[^"]+)"/);
        const titleMatch = card.match(/class="product-title[^"]*"[^>]*>([^<]+)</);
        if (!imgMatch || !titleMatch) continue;
        const imageUrl = safeEncodeUrl(`https://bucuria.md${imgMatch[1]}`);
        if (!imageUrl.startsWith('https://') || seen.has(imageUrl)) continue;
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
          dealUrl: linkMatch ? safeEncodeUrl(`https://bucuria.md${linkMatch[1]}`) : 'https://bucuria.md/catalog',
        });
      }
    }

    setCached(cacheKey, products, 6 * 60 * 60 * 1000);
    return products;
  } catch {
    return [];
  }
}

export async function searchBucuriaCatalog(query) {
  const items = await getBucuriaCatalog(5);
  const q = String(query || '').trim().toLowerCase();
  if (!q) return items;
  const tokens = q.split(/\s+/).filter(Boolean);
  return items.filter((p) => {
    const t = p.title.toLowerCase();
    return tokens.every((tok) => t.includes(tok));
  });
}

export function parseJyskHtml(html) {
  if (!html) return [];
  const blocks = html.split('data-ga4-id="').slice(1);
  const out = [];
  const seen = new Set();

  for (const block of blocks) {
    const ga4Id = block.match(/^([^"]+)"/)?.[1]?.trim() || '';
    const rawName = block.match(/data-ga4-name="([^"]+)"/)?.[1] || '';
    const rawCat = block.match(/data-ga4-category="([^"]+)"/)?.[1] || '';
    const rawPrice = block.match(/data-ga4-price="([^"]+)"/)?.[1] || '';
    const dealUrl = block.match(/itemprop="url"\s+href="([^"]+)"/)?.[1] || '';
    const imgMatch =
      block.match(/itemprop="image"\s+(?:data-src|src)="([^"]+)"/) ||
      block.match(/<img[^>]+(?:data-src|src)="((?:https?:\/\/jysk\.md)?\/frontend\/web\/uploads\/product\/[^"]+)"/i);

    let imgUrl = imgMatch?.[1] || '';
    if (imgUrl.startsWith('/')) imgUrl = `https://jysk.md${imgUrl}`;
    imgUrl = safeEncodeUrl(imgUrl);

    const title = decodeHtmlEntities(rawName);
    const category = decodeHtmlEntities(rawCat);
    const priceMdl = Number(String(rawPrice).replace(/\s+/g, '').replace(',', '.'));
    const key = ga4Id || imgUrl;
    if (!title || !imgUrl.startsWith('https://') || seen.has(key)) continue;
    seen.add(key);

    out.push({
      id: `jysk_${(ga4Id || imgUrl.replace(/[^a-zA-Z0-9]/g, '').slice(-16)).replace(/[^a-zA-Z0-9_-]/g, '')}`,
      ga4Id,
      source: 'jysk',
      chainId: 'jysk',
      shopTitle: 'JYSK',
      title,
      category,
      brand: 'JYSK',
      unit: '1 buc',
      ean: ga4Id,
      priceMdl: Number.isFinite(priceMdl) && priceMdl > 0 ? priceMdl : 0,
      oldPriceMdl: null,
      imageUrl: imgUrl,
      imageLargeUrl: imgUrl,
      dealUrl: dealUrl ? safeEncodeUrl(dealUrl.startsWith('/') ? `https://jysk.md${dealUrl}` : dealUrl) : 'https://jysk.md/ro/',
    });
  }
  return out;
}

export async function fetchJyskCategory(slug, lang = 'ro') {
  const safeLang = lang === 'ru' ? 'ru' : 'ro';
  const cacheKey = `jysk:cat:${safeLang}:${slug}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const url = `https://jysk.md/${safeLang}/category/${encodeURIComponent(slug)}`;
    const resp = await fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 12000);
    if (!resp.ok) return [];
    const html = await resp.text();
    const parsed = parseJyskHtml(html);
    setCached(cacheKey, parsed, 6 * 60 * 60 * 1000);
    return parsed;
  } catch {
    return [];
  }
}

export async function searchJyskMoldova(query, lang = 'ro') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const safeLang = lang === 'ru' ? 'ru' : 'ro';
  const cacheKey = `jysk:search:${safeLang}:${q}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const lists = await Promise.all(JYSK_CATEGORIES.map((slug) => fetchJyskCategory(slug, safeLang)));
    const seen = new Set();
    const tokens = q.split(/\s+/).filter(Boolean);
    const out = [];

    for (const list of lists) {
      for (const item of list) {
        const key = item.ga4Id || item.imageUrl;
        if (seen.has(key)) continue;
        const hay = `${item.title} ${item.category || ''}`.toLowerCase();
        if (tokens.every((tok) => hay.includes(tok))) {
          seen.add(key);
          out.push(item);
        }
      }
    }

    const sliced = out.slice(0, 24);
    setCached(cacheKey, sliced);
    return sliced;
  } catch {
    return [];
  }
}

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchMaximumMoldova(query, lang = 'ro', limit = 20) {
  const q = String(query || '').trim();
  if (!q) return [];
  const safeLang = lang === 'ru' ? 'ru' : 'ro';
  const maxItems = Math.max(1, Math.min(80, Number(limit) || 20));
  const cacheKey = `maximum:${safeLang}:${maxItems}:${q.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const url = `https://maximum.md/${safeLang}/search?query=${encodeURIComponent(q)}`;
    const resp = await fetchWithTimeout(
      url,
      { headers: { Accept: 'text/html' } },
      10000
    );
    if (!resp.ok) return [];
    const html = await resp.text();
    const cards = html.split('class="js-content product__item').slice(1);
    const out = [];
    const seen = new Set();

    for (const c of cards) {
      if (out.length >= maxItems) break;
      const idMatch = c.match(/href="\/(?:ro|ru)\/(\d+)\/"/);
      const imgMatch = c.match(
        /class="product__item__image"[\s\S]{0,500}?(?:data-src|src)="(https:\/\/i\.simpalsmedia\.com\/thumbor\/[^"]+\.(?:jpg|jpeg|webp|png))"/i
      );
      const titleMatch = c.match(
        /class="product__item__title"[\s\S]{0,400}?<a[^>]*>([\s\S]*?)<\/a>/i
      );
      const curPriceMatch = c.match(
        /class="product__item__price-current"[\s\S]{0,250}?<span>([\d\s.,]+)<\/span>/i
      );
      const oldPriceMatch = c.match(
        /class="product__item__price-old"[\s\S]{0,250}?<span>([\d\s.,]+)<\/span>/i
      );
      if (!imgMatch || !titleMatch) continue;

      const imgUrl = safeEncodeUrl(
        imgMatch[1]
          .replace('/thumbor/239x0/', '/thumbor/500x0/')
          .replace('/thumbor/250x0/', '/thumbor/500x0/')
      );
      const title = decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ' '));
      const maxId = idMatch?.[1] || '';
      const dedupeKey = maxId || imgUrl;
      if (!title || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const priceMdl = curPriceMatch
        ? Number(curPriceMatch[1].replace(/\s+/g, '').replace(',', '.'))
        : 0;
      const oldPriceRaw = oldPriceMatch
        ? Number(oldPriceMatch[1].replace(/\s+/g, '').replace(',', '.'))
        : null;
      const oldPriceMdl =
        Number.isFinite(oldPriceRaw) && oldPriceRaw > priceMdl ? oldPriceRaw : null;

      out.push({
        id: `maximum_${maxId || imgUrl.replace(/[^a-zA-Z0-9]/g, '').slice(-20)}`,
        maxId,
        source: 'maximum',
        chainId: 'terminal',
        shopTitle: 'Maximum',
        title,
        brand: /\blego\b/i.test(title) ? 'LEGO' : 'Maximum',
        unit: '1 buc',
        ean: maxId,
        priceMdl: Number.isFinite(priceMdl) && priceMdl > 0 ? priceMdl : 0,
        oldPriceMdl,
        imageUrl: imgUrl,
        imageLargeUrl: imgUrl,
        dealUrl: maxId ? `https://maximum.md/${safeLang}/${maxId}/` : url,
      });
    }

    setCached(cacheKey, out);
    return out;
  } catch {
    return [];
  }
}

export async function searchOpenFoodFactsPhoto(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const cacheKey = `off:${q.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=6`;
    const resp = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 9000);
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    const items = Array.isArray(data?.products) ? data.products : [];
    const out = items
      .map((p) => {
        const img = safeEncodeUrl(p.image_front_url || p.image_url || '');
        if (!img.startsWith('https://')) return null;
        return {
          title: String(p.product_name || p.product_name_en || '').trim(),
          brand: String(p.brands || '').trim(),
          imageUrl: img,
          source: 'openfoodfacts',
        };
      })
      .filter(Boolean);
    setCached(cacheKey, out, 6 * 60 * 60 * 1000);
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
  const normQ = normalizeSearchText(q);
  const tokens = normQ.split(/\s+/).filter((w) => w.length >= 2);
  const isLegoQuery = normQ.includes('lego') && !normQ.includes('construct') && !normQ.includes('set');

  const settled = await Promise.allSettled([
    searchZakazStore(zakazStores[0].id, q, lang),
    searchZakazStore(zakazStores[1].id, q, lang),
    searchMooldoDeals(q, lang),
    searchJyskMoldova(q, lang),
    searchBucuriaCatalog(q),
    searchMaximumMoldova(q, lang, 24),
    isLegoQuery ? searchMaximumMoldova(`set de constructie ${q}`, lang, 30) : Promise.resolve([]),
  ]);

  const metroRes = settled[0].status === 'fulfilled' ? settled[0].value : [];
  const bonusRes = settled[1].status === 'fulfilled' ? settled[1].value : [];
  const mooldoRes = settled[2].status === 'fulfilled' ? settled[2].value : { products: [] };
  const jyskRes = settled[3].status === 'fulfilled' ? settled[3].value : [];
  const bucuriaRes = settled[4].status === 'fulfilled' ? settled[4].value : [];
  const maxDirectRes = settled[5].status === 'fulfilled' ? settled[5].value : [];
  const maxLegoSetsRes = settled[6].status === 'fulfilled' ? settled[6].value : [];
  const maximumRes = [...maxLegoSetsRes, ...maxDirectRes];

  // Prioritize strict token matches so fuzzy matches like "Gogoși Lago" don't pollute "lego" searches
  const filterRelevant = (list) => {
    if (tokens.length === 0) return list;
    return list.filter((it) => {
      const hay = normalizeSearchText(`${it.title || ''} ${it.brand || ''}`);
      return tokens.every((tok) => hay.includes(tok));
    });
  };

  const relSources = [
    filterRelevant(maxLegoSetsRes),
    filterRelevant(mooldoRes.products),
    filterRelevant(jyskRes),
    filterRelevant(bucuriaRes),
    filterRelevant(metroRes),
    filterRelevant(bonusRes),
    filterRelevant(maxDirectRes),
  ];

  const hasStrictMatches = relSources.some((arr) => arr.length > 0);
  const lists = hasStrictMatches
    ? relSources
    : [mooldoRes.products, jyskRes, bucuriaRes, metroRes, bonusRes, maximumRes];

  const combined = [];
  const seenUrls = new Set();
  const pushUnique = (item) => {
    if (!item?.imageUrl || seenUrls.has(item.imageUrl)) return;
    seenUrls.add(item.imageUrl);
    combined.push(item);
  };

  const maxLen = Math.max(...lists.map((l) => l.length), 0);
  for (let i = 0; i < maxLen; i++) {
    for (const list of lists) {
      if (list[i]) pushUnique(list[i]);
      if (combined.length >= 30) break;
    }
    if (combined.length >= 30) break;
  }

  return combined.slice(0, 30);
}
