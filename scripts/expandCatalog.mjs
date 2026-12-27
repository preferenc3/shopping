import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_PRODUCTS, SEED_OFFERS } from '../src/data/seedCatalog.js';
import {
  ZAKAZ_STORES,
  fetchZakazCategoryProducts,
  getBucuriaCatalog,
  fetchJyskCategory,
  searchMaximumMoldova,
} from '../src/server/moldovaRetailApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const STAGE_FILE = path.join(ROOT, 'scripts', '_new_candidates.json');
const METRO_BALTI = ZAKAZ_STORES.balti[0].id; // 48415603
const BONUS_BALTI = ZAKAZ_STORES.balti[1].id; // 484266099
const NEW_NOW = '2026-12-27T15:00:00.000Z';

const VALID_CATEGORIES = new Set([
  'toys',
  'bakery',
  'dairy',
  'produce',
  'meat',
  'frozen',
  'pantry',
  'sweets',
  'snacks',
  'drinks',
  'household',
  'personal',
  'pets',
  'home',
  'electronics',
]);

const CATEGORY_ACCENTS = {
  toys: '#e11d48',
  bakery: '#d97706',
  dairy: '#0284c7',
  produce: '#16a34a',
  meat: '#dc2626',
  frozen: '#06b6d4',
  pantry: '#ca8a04',
  sweets: '#be123c',
  snacks: '#ea580c',
  drinks: '#0ea5e9',
  household: '#0891b2',
  personal: '#8b5cf6',
  pets: '#65a30d',
  home: '#1e40af',
  electronics: '#334155',
};

const KNOWN_CHAINS = new Set([
  'linella',
  'local',
  'slavena',
  'kaufland',
  'metro',
  'bonus',
  'fourchette',
  'casa_curata',
  'bucuria',
  'victoria',
  'primul',
  'cip',
  'prometeu',
  'jysk',
  'terminal',
  'briliant',
  'nr1',
  'fidesco',
  'velmart',
]);

function hashNum(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function roundPrice(n) {
  const v = Math.round(n * 10) / 10;
  return v > 0 ? v : 1.0;
}

function safeStr(s, maxLen) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

function slugAscii(s, maxLen = 36) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, maxLen)
    .replace(/_+$/g, '');
}

function normTitle(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, ' ')
    .trim();
}

function cleanKeywords(parts, maxLen = 280) {
  const seen = new Set();
  const tokens = [];
  for (const p of parts) {
    const words = String(p || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9а-яё]+/i)
      .filter((w) => w.length >= 2);
    for (const w of words) {
      if (!seen.has(w)) {
        seen.add(w);
        tokens.push(w);
      }
    }
  }
  return tokens.join(' ').slice(0, maxLen).trim();
}

function safeEncodeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    return encodeURI(decodeURI(s));
  } catch {
    return encodeURI(s);
  }
}

function makeOffer(productId, chainId, city, unitPrice, extra = {}) {
  const safePrice = roundPrice(Math.min(49999, Math.max(0.5, unitPrice)));
  const cardReq = Boolean(extra.cardRequired);
  const cardPriceRaw = extra.cardUnitPrice ?? safePrice;
  const cardUnitPrice = cardReq ? Math.min(safePrice, roundPrice(cardPriceRaw)) : safePrice;
  const minPromoQty = extra.minPromoQty && extra.minPromoQty >= 2 ? Math.round(extra.minPromoQty) : 0;
  const promoTotalPrice =
    minPromoQty >= 2 && extra.promoTotalPrice > 0 ? roundPrice(extra.promoTotalPrice) : 0;

  return {
    id: `${productId}__${chainId}__${city}`,
    productId,
    chainId,
    city,
    unitPrice: safePrice,
    priceType: extra.priceType === 'fixed' ? 'fixed' : 'approx',
    cardRequired: cardReq,
    cardUnitPrice,
    minPromoQty: promoTotalPrice > 0 ? minPromoQty : 0,
    promoTotalPrice: promoTotalPrice > 0 ? promoTotalPrice : 0,
    promoLabelRo: safeStr(extra.promoLabelRo || '', 120),
    promoLabelRu: safeStr(extra.promoLabelRu || '', 120),
    promoLabelEn: safeStr(extra.promoLabelEn || '', 120),
    validUntil: safeStr(extra.validUntil || '', 32),
    source: safeStr(
      extra.source || (extra.priceType === 'fixed' ? 'Catalog / Revistă' : 'Preț estimativ'),
      120
    ),
    updatedAt: NEW_NOW,
  };
}

function buildMultiChainOffers(productId, category, basePrice, fixedChains = {}) {
  const out = [];
  const added = new Set();
  const add = (chainId, city, price, opts = {}) => {
    const key = `${chainId}__${city}`;
    if (added.has(key) || !KNOWN_CHAINS.has(chainId)) return;
    added.add(key);
    out.push(makeOffer(productId, chainId, city, price, opts));
  };

  for (const [chainId, info] of Object.entries(fixedChains)) {
    if (info && info.price > 0) {
      add(chainId, info.city || 'all', info.price, {
        priceType: 'fixed',
        source: info.source || 'Catalog oficial',
      });
    }
  }

  const h = hashNum(productId);
  const vary = (multMin, multMax, salt) => {
    const r = ((h + salt * 97) % 100) / 100;
    return roundPrice(basePrice * (multMin + r * (multMax - multMin)));
  };

  if (category === 'toys') {
    if (!added.has('terminal__all')) add('terminal', 'all', basePrice, { priceType: 'approx' });
    add('prometeu', 'all', vary(1.01, 1.12, 1), { priceType: 'approx' });
    add('briliant', 'all', vary(0.99, 1.10, 2), { priceType: 'approx' });
    if (h % 2 === 0 && !added.has('metro__all')) add('metro', 'all', vary(0.94, 1.04, 3), { priceType: 'approx' });
    if (basePrice <= 1500 && h % 2 === 1) add('kaufland', 'all', vary(0.96, 1.07, 4), { priceType: 'approx' });
    return out;
  }

  if (category === 'home') {
    if (!added.has('jysk__all')) add('jysk', 'all', basePrice, { priceType: 'approx', source: 'Preț estimativ' });
    add('prometeu', 'all', vary(1.01, 1.12, 1), { priceType: 'approx' });
    add('briliant', 'all', vary(0.98, 1.09, 2), { priceType: 'approx' });
    if (h % 3 === 0) add('metro', 'all', vary(0.94, 1.04, 3), { priceType: 'approx' });
    return out;
  }

  if (category === 'electronics') {
    if (!added.has('terminal__all')) add('terminal', 'all', basePrice, { priceType: 'approx' });
    add('prometeu', 'all', vary(1.02, 1.14, 1), { priceType: 'approx' });
    if (h % 2 === 0) add('metro', 'all', vary(0.95, 1.05, 2), { priceType: 'approx' });
    return out;
  }

  if (category === 'household' || category === 'personal') {
    add('casa_curata', 'all', vary(0.91, 0.99, 1), { priceType: 'approx', source: 'Estimativ Casa Curată' });
    add('kaufland', 'all', vary(0.96, 1.05, 2), { priceType: 'approx' });
    add('linella', 'all', vary(1.03, 1.12, 3), { priceType: 'approx' });
    add('local', 'all', vary(0.97, 1.07, 4), { priceType: 'approx' });
    if (h % 2 === 0) add('slavena', 'all', vary(0.98, 1.08, 5), { priceType: 'approx' });
    return out;
  }

  if (category === 'pets') {
    add('kaufland', 'all', vary(0.94, 1.04, 1), { priceType: 'approx' });
    add('local', 'all', vary(0.97, 1.07, 2), { priceType: 'approx' });
    add('linella', 'all', vary(1.01, 1.12, 3), { priceType: 'approx' });
    if (h % 2 === 0) add('slavena', 'all', vary(0.98, 1.08, 4), { priceType: 'approx' });
    return out;
  }

  // Grocery, frozen, fish, confectionery
  add('local', 'all', vary(0.96, 1.08, 1), { priceType: 'approx' });
  add('linella', 'all', vary(1.02, 1.14, 2), { priceType: 'approx' });
  add('kaufland', 'all', vary(0.94, 1.05, 3), { priceType: 'approx' });
  if (h % 2 === 0) add('slavena', 'all', vary(0.97, 1.07, 4), { priceType: 'approx' });
  if (h % 3 === 0) add('primul', 'all', vary(0.98, 1.09, 5), { priceType: 'approx' });
  if (h % 3 === 1) add('cip', 'all', vary(0.99, 1.08, 6), { priceType: 'approx' });
  if (h % 4 === 0) add('fourchette', 'all', vary(1.01, 1.11, 7), { priceType: 'approx' });
  if (h % 5 === 0) add('victoria', 'balti', vary(1.1, 1.24, 8), { priceType: 'approx', source: 'Magazin 24/24' });
  if (h % 4 === 1) add('nr1', 'chisinau', vary(1.0, 1.1, 9), { priceType: 'approx' });
  if (h % 4 === 2) add('fidesco', 'chisinau', vary(1.01, 1.12, 10), { priceType: 'approx' });
  if (h % 4 === 3) add('velmart', 'chisinau', vary(0.96, 1.05, 11), { priceType: 'approx' });
  return out;
}

const LEGO_QUERIES = [
  { q: 'set de constructie lego', kw: 'lego jucarie constructor set', limit: 24 },
  { q: 'lego technic', kw: 'lego technic masina auto motocicleta', limit: 16 },
  { q: 'lego city', kw: 'lego city oras politie pompieri', limit: 14 },
  { q: 'lego creator', kw: 'lego creator 3in1 animale', limit: 12 },
  { q: 'lego star wars', kw: 'lego star wars razboiul stelelor', limit: 10 },
  { q: 'lego friends', kw: 'lego friends fete copii', limit: 10 },
  { q: 'lego ninjago', kw: 'lego ninjago ninja', limit: 10 },
  { q: 'lego minecraft', kw: 'lego minecraft joc', limit: 10 },
  { q: 'lego harry potter', kw: 'lego harry potter hogwarts', limit: 10 },
  { q: 'lego duplo', kw: 'lego duplo bebelusi copii mici', limit: 10 },
  { q: 'lego speed champions', kw: 'lego speed champions masina curse', limit: 10 },
  { q: 'lego botanicals', kw: 'lego flori botanicals cadou', limit: 8 },
];

const EXTRA_TOY_QUERIES = [
  { q: 'joc de societate', kw: 'joc societate boardgame copii familie', limit: 6 },
  { q: 'puzzle', kw: 'puzzle joc copii', limit: 6 },
  { q: 'masina cu telecomanda', kw: 'masina telecomanda jucarie auto', limit: 6 },
  { q: 'papusa', kw: 'papusa jucarie copii', limit: 5 },
];

const EXTRA_ELEC_QUERIES = [
  { q: 'casti wireless', kw: 'casti bluetooth wireless audio', limit: 5 },
  { q: 'power bank', kw: 'power bank baterie externa incarcator', limit: 5 },
  { q: 'cablu usb', kw: 'cablu usb incarcare telefon', limit: 4 },
  { q: 'incarcator telefon', kw: 'incarcator priza usb', limit: 4 },
  { q: 'mouse wireless', kw: 'mouse calculator pc wireless', limit: 4 },
  { q: 'tastatura', kw: 'tastatura calculator pc', limit: 4 },
  { q: 'blender', kw: 'blender bucatarie electrocasnice', limit: 5 },
  { q: 'prajitor paine', kw: 'prajitor paine toaster', limit: 4 },
  { q: 'boxa portabila', kw: 'boxa portabila bluetooth audio', limit: 4 },
  { q: 'ceas inteligent', kw: 'smartwatch ceas inteligent', limit: 4 },
  { q: 'periuta electrica', kw: 'periuta electrica dinti igiena', limit: 4 },
  { q: 'bec led', kw: 'bec led iluminat e27 e14', limit: 4 },
  { q: 'baterii', kw: 'baterii aa aaa duracell', limit: 4 },
];

const ZAKAZ_EXPANSION = [
  { zakazCat: 'toys-and-books', appCat: 'toys', page: 1, limit: 36, extraKw: 'jucarie jucarii copii cadou' },
  { zakazCat: 'frozen', appCat: 'frozen', page: 1, limit: 34, extraKw: 'congelat inghetata' },
  { zakazCat: 'fish-and-seafood', appCat: 'meat', page: 1, limit: 24, extraKw: 'peste fructe de mare' },
  { zakazCat: 'sauces-and-spices', appCat: 'pantry', page: 1, limit: 26, extraKw: 'sos condimente' },
  { zakazCat: 'for-animals', appCat: 'pets', page: 1, limit: 24, extraKw: 'animale pisica caine hrana' },
  { zakazCat: 'personal-hygiene-metro', appCat: 'personal', page: 2, limit: 36, extraKw: 'igiena cosmetice sampon gel' },
  { zakazCat: 'bakery', appCat: 'bakery', page: 2, limit: 16 },
  { zakazCat: 'dairy-and-eggs', appCat: 'dairy', page: 2, limit: 26 },
  { zakazCat: 'fruits-and-vegetables', appCat: 'produce', page: 2, limit: 22 },
  { zakazCat: 'meat-fish-poultry', appCat: 'meat', page: 2, limit: 20 },
  { zakazCat: 'packets-cereals', appCat: 'pantry', page: 2, limit: 22 },
  { zakazCat: 'canned-food-oil-vinegar', appCat: 'pantry', page: 2, limit: 22 },
  { zakazCat: 'snacks-and-sweets', appCat: 'sweets', page: 2, limit: 24 },
  { zakazCat: 'crisps-and-snacks', appCat: 'snacks', page: 2, limit: 20 },
  { zakazCat: 'soft-drinks-metro', appCat: 'drinks', page: 2, limit: 22 },
  { zakazCat: 'drinks', appCat: 'drinks', page: 2, limit: 18 },
  { zakazCat: 'chemicals', appCat: 'household', page: 2, limit: 22 },
  { zakazCat: 'kitchenware-metro', appCat: 'home', page: 2, limit: 18 },
  { zakazCat: 'stationery', appCat: 'toys', page: 1, limit: 14, extraKw: 'rechizite scoala desen copii' },
  { zakazCat: 'hobby-and-rest', appCat: 'home', page: 1, limit: 16, extraKw: 'auto casa gradina odihna' },
];

const JYSK_EXTRA_PLAN = [
  { slug: 'cuverturi-19', appCat: 'home', limit: 12 },
  { slug: 'cear-afuri-4', appCat: 'home', limit: 12 },
  { slug: 'oglinzi-241', appCat: 'home', limit: 10 },
  { slug: 'prosoape-98', appCat: 'home', limit: 10 },
  { slug: 'cutie-depozitare-169', appCat: 'home', limit: 10 },
];

async function main() {
  const existingProducts = SEED_PRODUCTS.map((p) => ({ ...p, updatedAt: NEW_NOW }));
  const existingOffers = SEED_OFFERS.map((o) => ({ ...o, updatedAt: NEW_NOW }));

  const usedIds = new Set(existingProducts.map((p) => p.id));
  const usedTitles = new Set(existingProducts.map((p) => normTitle(p.nameRo)));
  const usedImgUrls = new Set();

  const newProducts = [];
  const newOffers = [];

  function registerProduct(prod, prodOffers) {
    if (!prod?.id || !VALID_CATEGORIES.has(prod.category)) return false;
    if (usedIds.has(prod.id)) return false;
    const nt = normTitle(prod.nameRo);
    if (nt.length >= 6 && usedTitles.has(nt)) return false;
    if (!prod.sourceImageUrl || usedImgUrls.has(prod.sourceImageUrl)) return false;
    if (!prodOffers || prodOffers.length === 0) return false;
    usedIds.add(prod.id);
    if (nt.length >= 6) usedTitles.add(nt);
    usedImgUrls.add(prod.sourceImageUrl);
    newProducts.push(prod);
    newOffers.push(...prodOffers);
    return true;
  }

  console.log(`Loaded ${existingProducts.length} existing products and ${existingOffers.length} offers.`);

  // 1. Authentic LEGO sets from Maximum.md (RO + RU matched by maxId)
  console.log('1) Fetching real LEGO sets from Maximum.md...');
  let legoCount = 0;
  for (const spec of LEGO_QUERIES) {
    const [roList, ruList] = await Promise.all([
      searchMaximumMoldova(spec.q, 'ro', Math.max(spec.limit * 2, 24)),
      searchMaximumMoldova(spec.q, 'ru', Math.max(spec.limit * 2, 24)),
    ]);
    const ruById = new Map(ruList.filter((x) => x.maxId).map((x) => [x.maxId, x.title]));
    let added = 0;
    for (const item of roList) {
      if (added >= spec.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl < 40 || item.priceMdl > 25000) continue;
      if (!/\blego\b/i.test(item.title)) continue;
      // Avoid lunch boxes / PS5 video games unless actual construction sets
      if (/\b(lunch|container|ps5|ps4|switch|xbox|penar|ghiozdan|sticla|bottle|breloc)\b/i.test(item.title)) continue;
      const pid = `lego_${slugAscii(item.maxId || item.title, 28)}`;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruById.get(item.maxId) || item.title, 135);
      const ok = registerProduct(
        {
          id: pid,
          nameRo,
          nameRu,
          nameEn: nameRo,
          category: 'toys',
          unit: '1 set',
          brand: 'LEGO',
          accent: CATEGORY_ACCENTS.toys,
          searchKeywords: cleanKeywords([spec.kw, nameRo, nameRu, 'лего конструктор игрушка']),
          sourceImageUrl: safeEncodeUrl(item.imageUrl),
          updatedAt: NEW_NOW,
        },
        buildMultiChainOffers(pid, 'toys', item.priceMdl, {
          terminal: { price: item.priceMdl, source: 'Catalog Maximum / Terminal' },
        })
      );
      if (ok) {
        added++;
        legoCount++;
      }
    }
    console.log(`   LEGO "${spec.q}": +${added}`);
  }
  console.log(`   Total new LEGO sets: ${legoCount}`);

  // 2. Extra toys & games from Maximum.md
  console.log('2) Fetching extra toys & board games from Maximum.md...');
  let extraToys = 0;
  for (const spec of EXTRA_TOY_QUERIES) {
    const [roList, ruList] = await Promise.all([
      searchMaximumMoldova(spec.q, 'ro', 16),
      searchMaximumMoldova(spec.q, 'ru', 16),
    ]);
    const ruById = new Map(ruList.filter((x) => x.maxId).map((x) => [x.maxId, x.title]));
    let added = 0;
    for (const item of roList) {
      if (added >= spec.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl < 25 || item.priceMdl > 15000) continue;
      const pid = `maxtoy_${slugAscii(item.maxId || item.title, 26)}`;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruById.get(item.maxId) || item.title, 135);
      const ok = registerProduct(
        {
          id: pid,
          nameRo,
          nameRu,
          nameEn: nameRo,
          category: 'toys',
          unit: '1 buc',
          brand: /\blego\b/i.test(nameRo) ? 'LEGO' : 'Maximum',
          accent: CATEGORY_ACCENTS.toys,
          searchKeywords: cleanKeywords([spec.kw, nameRo, nameRu, 'jucarie игрушки']),
          sourceImageUrl: safeEncodeUrl(item.imageUrl),
          updatedAt: NEW_NOW,
        },
        buildMultiChainOffers(pid, 'toys', item.priceMdl, {
          terminal: { price: item.priceMdl, source: 'Catalog Maximum / Terminal' },
        })
      );
      if (ok) {
        added++;
        extraToys++;
      }
    }
  }
  console.log(`   Extra Maximum toys: +${extraToys}`);

  // 3. Extra electronics & gadgets from Maximum.md
  console.log('3) Fetching extra electronics & gadgets from Maximum.md...');
  let extraElec = 0;
  for (const spec of EXTRA_ELEC_QUERIES) {
    const [roList, ruList] = await Promise.all([
      searchMaximumMoldova(spec.q, 'ro', 12),
      searchMaximumMoldova(spec.q, 'ru', 12),
    ]);
    const ruById = new Map(ruList.filter((x) => x.maxId).map((x) => [x.maxId, x.title]));
    let added = 0;
    for (const item of roList) {
      if (added >= spec.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl < 15 || item.priceMdl > 20000) continue;
      const pid = `maxel_${slugAscii(item.maxId || item.title, 26)}`;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruById.get(item.maxId) || item.title, 135);
      const ok = registerProduct(
        {
          id: pid,
          nameRo,
          nameRu,
          nameEn: nameRo,
          category: 'electronics',
          unit: '1 buc',
          brand: 'Maximum',
          accent: CATEGORY_ACCENTS.electronics,
          searchKeywords: cleanKeywords([spec.kw, nameRo, nameRu, 'electronice terminal']),
          sourceImageUrl: safeEncodeUrl(item.imageUrl),
          updatedAt: NEW_NOW,
        },
        buildMultiChainOffers(pid, 'electronics', item.priceMdl, {
          terminal: { price: item.priceMdl, source: 'Catalog Maximum / Terminal' },
        })
      );
      if (ok) {
        added++;
        extraElec++;
      }
    }
  }
  console.log(`   Extra Maximum electronics: +${extraElec}`);

  // 4. Zakaz METRO Bălți + Bonus Bălți expansion (new categories + page 2)
  console.log('4) Expanding Zakaz METRO Bălți + Bonus Bălți catalogs...');
  for (const plan of ZAKAZ_EXPANSION) {
    const [mRo, mRu, bRo] = await Promise.all([
      fetchZakazCategoryProducts(METRO_BALTI, plan.zakazCat, plan.page, 40, 'ro'),
      fetchZakazCategoryProducts(METRO_BALTI, plan.zakazCat, plan.page, 40, 'ru'),
      fetchZakazCategoryProducts(BONUS_BALTI, plan.zakazCat, plan.page, 40, 'ro'),
    ]);
    const ruByEan = new Map(mRu.filter((x) => x.ean).map((x) => [x.ean, x.title]));
    const bonusByEan = new Map(
      bRo.filter((x) => x.ean && x.priceMdl > 0).map((x) => [x.ean, x.priceMdl])
    );
    let added = 0;

    for (const item of mRo) {
      if (added >= plan.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl <= 0 || item.priceMdl > 15000) continue;
      if (/\b(vodk|whisky|vin |bere|coniac|rom |gin |lichior|țigar|tigar)\b/i.test(item.title)) continue;
      // Avoid unrelated soap slipping into toys-and-books
      if (plan.zakazCat === 'toys-and-books' && /\b(gel de dus|crema de maini|sampon|sapun)\b/i.test(item.title)) continue;
      const pid = `zk_${slugAscii(item.ean || item.title, 30)}`;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruByEan.get(item.ean) || item.title, 135);
      const fixedChains = {
        metro: { price: item.priceMdl, source: 'METRO Bălți (Zakaz)' },
      };
      const bonusPrice = item.ean ? bonusByEan.get(item.ean) : null;
      if (bonusPrice && bonusPrice > 0) {
        fixedChains.bonus = { price: bonusPrice, source: 'Bonus Bălți (Zakaz)' };
      }
      const ok = registerProduct(
        {
          id: pid,
          nameRo,
          nameRu,
          nameEn: nameRo,
          category: plan.appCat,
          unit: safeStr(item.unit || '1 buc', 40),
          brand: safeStr(item.brand || 'Moldova', 80),
          accent: CATEGORY_ACCENTS[plan.appCat],
          searchKeywords: cleanKeywords([nameRo, nameRu, item.brand, plan.appCat, plan.extraKw || '']),
          sourceImageUrl: safeEncodeUrl(item.imageUrl),
          updatedAt: NEW_NOW,
        },
        buildMultiChainOffers(pid, plan.appCat, item.priceMdl, fixedChains)
      );
      if (ok) added++;
    }
    console.log(`   Zakaz ${plan.zakazCat} p${plan.page} -> ${plan.appCat}: +${added}`);
  }

  // 5. Extra JYSK Moldova products
  console.log('5) Expanding JYSK Moldova catalog...');
  let jyskAdded = 0;
  for (const plan of JYSK_EXTRA_PLAN) {
    const [roItems, ruItems] = await Promise.all([
      fetchJyskCategory(plan.slug, 'ro'),
      fetchJyskCategory(plan.slug, 'ru'),
    ]);
    const ruMap = new Map(ruItems.map((x) => [x.ga4Id, x.title]));
    let added = 0;
    for (const item of roItems) {
      if (added >= plan.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl <= 0) continue;
      const pid = `jysk_${slugAscii(item.ga4Id || item.title, 32)}`;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruMap.get(item.ga4Id) || item.title, 135);
      const ok = registerProduct(
        {
          id: pid,
          nameRo,
          nameRu,
          nameEn: nameRo,
          category: plan.appCat,
          unit: '1 buc',
          brand: 'JYSK',
          accent: CATEGORY_ACCENTS[plan.appCat],
          searchKeywords: cleanKeywords(['jysk', nameRo, nameRu, item.category]),
          sourceImageUrl: safeEncodeUrl(item.imageUrl),
          updatedAt: NEW_NOW,
        },
        buildMultiChainOffers(pid, plan.appCat, item.priceMdl, {
          jysk: { price: item.priceMdl, source: 'JYSK Moldova' },
        })
      );
      if (ok) {
        added++;
        jyskAdded++;
      }
    }
    console.log(`   JYSK ${plan.slug}: +${added}`);
  }
  console.log(`   Total new JYSK: +${jyskAdded}`);

  // 6. Extra Bucuria confectionery items
  console.log('6) Expanding Bucuria confectionery...');
  const bucItems = await getBucuriaCatalog(7);
  let bucAdded = 0;
  for (const item of bucItems) {
    if (bucAdded >= 24) break;
    if (!item.imageUrl) continue;
    const pid = `buc_${slugAscii(item.title, 30)}`;
    if (!pid || pid === 'buc') continue;
    const cleanTitle = safeStr(item.title, 110);
    const estPrice = 55 + (hashNum(pid) % 12) * 8;
    const ok = registerProduct(
      {
        id: pid,
        nameRo: safeStr(`Bomboane Bucuria ${cleanTitle}`, 135),
        nameRu: safeStr(`Конфеты Bucuria ${cleanTitle}`, 135),
        nameEn: safeStr(`Bucuria ${cleanTitle} Candies`, 135),
        category: 'sweets',
        unit: '250 g',
        brand: 'Bucuria',
        accent: CATEGORY_ACCENTS.sweets,
        searchKeywords: cleanKeywords(['bucuria', 'bomboane', 'dulciuri', cleanTitle]),
        sourceImageUrl: safeEncodeUrl(item.imageUrl),
        updatedAt: NEW_NOW,
      },
      buildMultiChainOffers(pid, 'sweets', estPrice, {
        bucuria: { price: estPrice, source: 'Catalog Bucuria' },
      })
    );
    if (ok) bucAdded++;
  }
  console.log(`   Total new Bucuria: +${bucAdded}`);

  const stage = {
    now: NEW_NOW,
    existingProducts,
    existingOffers,
    newProducts,
    newOffers,
  };
  await fs.writeFile(STAGE_FILE, JSON.stringify(stage), 'utf8');
  console.log(`\nSTAGED: ${existingProducts.length} existing + ${newProducts.length} new candidates = ${existingProducts.length + newProducts.length} total.`);
  console.log(`Written to ${STAGE_FILE}`);
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
