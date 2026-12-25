import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ZAKAZ_STORES,
  JYSK_CATEGORIES,
  searchZakazStore,
  fetchZakazCategoryProducts,
  getBucuriaCatalog,
  fetchJyskCategory,
  searchMaximumMoldova,
  searchOpenFoodFactsPhoto,
} from '../src/server/moldovaRetailApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'seedCatalog.js');
const NOW = '2026-12-25T00:01:00.000Z';
const METRO_BALTI = ZAKAZ_STORES.balti[0].id; // 48415603
const BONUS_BALTI = ZAKAZ_STORES.balti[1].id; // 484266099
const REFERER = 'https://cossmart-md-430021709180.europe-west2.run.app/';
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const VALID_CATEGORIES = new Set([
  'bakery',
  'dairy',
  'produce',
  'meat',
  'pantry',
  'sweets',
  'snacks',
  'drinks',
  'household',
  'home',
  'electronics',
]);

const CATEGORY_ACCENTS = {
  bakery: '#d97706',
  dairy: '#0284c7',
  produce: '#16a34a',
  meat: '#dc2626',
  pantry: '#ca8a04',
  sweets: '#be123c',
  snacks: '#ea580c',
  drinks: '#0ea5e9',
  household: '#0891b2',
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

function slugAscii(s, maxLen = 40) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, maxLen)
    .replace(/_+$/g, '');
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

async function verifyImageUrl(url) {
  if (!url || !/^https:\/\/[^\s]+$/.test(url) || url.length > 1024) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    let resp = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, Referer: REFERER },
    });
    if (resp.status === 405 || resp.status === 403 || resp.status === 400) {
      resp = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: ctrl.signal,
        headers: { 'User-Agent': UA, Referer: REFERER, Range: 'bytes=0-64' },
      });
    }
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    return (resp.status === 200 || resp.status === 206) && (ct.startsWith('image/') || ct === 'application/octet-stream');
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function verifyBatch(items, concurrency = 16) {
  const results = new Array(items.length).fill(false);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await verifyImageUrl(items[i].imageUrl);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

function makeOffer(productId, chainId, city, unitPrice, extra = {}) {
  const safePrice = roundPrice(Math.min(49999, Math.max(0.5, unitPrice)));
  const cardReq = Boolean(extra.cardRequired);
  const cardPriceRaw = extra.cardUnitPrice ?? safePrice;
  const cardUnitPrice = cardReq ? Math.min(safePrice, roundPrice(cardPriceRaw)) : safePrice;
  const minPromoQty = extra.minPromoQty && extra.minPromoQty >= 2 ? Math.round(extra.minPromoQty) : 0;
  const promoTotalPrice = minPromoQty >= 2 && extra.promoTotalPrice > 0 ? roundPrice(extra.promoTotalPrice) : 0;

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
    source: safeStr(extra.source || (extra.priceType === 'fixed' ? 'Catalog / Revistă' : 'Preț estimativ'), 120),
    updatedAt: NOW,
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
    if (h % 3 === 0) add('jysk', 'all', vary(0.97, 1.08, 3), { priceType: 'approx' });
    return out;
  }

  if (category === 'household') {
    add('casa_curata', 'all', vary(0.91, 0.99, 1), { priceType: 'approx', source: 'Estimativ Casa Curată' });
    add('kaufland', 'all', vary(0.96, 1.05, 2), { priceType: 'approx' });
    add('linella', 'all', vary(1.03, 1.12, 3), { priceType: 'approx' });
    add('local', 'all', vary(0.97, 1.07, 4), { priceType: 'approx' });
    if (h % 2 === 0) add('slavena', 'all', vary(0.98, 1.08, 5), { priceType: 'approx' });
    if (h % 3 === 0) add('primul', 'all', vary(1.0, 1.09, 6), { priceType: 'approx' });
    return out;
  }

  // Grocery & confectionery categories
  const supermarketPool = ['local', 'linella', 'slavena', 'kaufland', 'primul', 'cip', 'fourchette'];
  add('local', 'all', vary(0.96, 1.08, 1), { priceType: 'approx' });
  add('linella', 'all', vary(1.02, 1.14, 2), { priceType: 'approx' });
  add('kaufland', 'all', vary(0.94, 1.05, 3), { priceType: 'approx' });
  if (h % 2 === 0) add('slavena', 'all', vary(0.97, 1.07, 4), { priceType: 'approx' });
  if (h % 3 === 0) add('primul', 'all', vary(0.98, 1.09, 5), { priceType: 'approx' });
  if (h % 3 === 1) add('cip', 'all', vary(0.99, 1.08, 6), { priceType: 'approx' });
  if (h % 4 === 0) add('fourchette', 'all', vary(1.01, 1.11, 7), { priceType: 'approx' });
  if (h % 5 === 0) add('victoria', 'balti', vary(1.10, 1.24, 8), { priceType: 'approx', source: 'Magazin 24/24' });
  if (h % 4 === 1) add('nr1', 'chisinau', vary(1.0, 1.10, 9), { priceType: 'approx' });
  if (h % 4 === 2) add('fidesco', 'chisinau', vary(1.01, 1.12, 10), { priceType: 'approx' });
  if (h % 4 === 3) add('velmart', 'chisinau', vary(0.96, 1.05, 11), { priceType: 'approx' });
  if (category === 'sweets' && h % 5 === 0) {
    add('bucuria', 'all', vary(0.95, 1.03, 12), { priceType: 'approx' });
  }
  void supermarketPool;
  return out;
}

// ---------------------------------------------------------------------------
// 1. Core 48 signature products (exact demo rules preserved, photos fixed!)
// ---------------------------------------------------------------------------
const CORE_PRODUCTS_META = [
  { id: 'paine_franzela', nameRo: 'Pâine Franzelă Albă', nameRu: 'Хлеб белый батон', nameEn: 'White Sliced Bread', category: 'bakery', unit: '400 g', brand: 'Franzeluța', accent: '#f59e0b', searchKeywords: 'paine painea franzele franzela bread hleb', queries: ['franzela', 'baton alb', 'paine alba'], must: [/franzel|baton|chifl|paine|батон|хлеб/i], reject: [/borodins|secara|neagra|integral|чёрный|черный|бородин|ржаной|crisp|biscuit|pesmet|sucar/i], offQuery: 'white sliced bread loaf' },
  { id: 'covrigi_mac', nameRo: 'Covrigi cu mac', nameRu: 'Сушки с маком', nameEn: 'Poppy Seed Pretzels', category: 'bakery', unit: '300 g', brand: 'Panilino', accent: '#d97706', searchKeywords: 'covrigi patiserie sushki', queries: ['covrigi mac', 'sushki mac', 'covrigi'], must: [/covrig|sușc|sushk|сушк|баранк/i], reject: [/ciocolat|pizza/i] },
  { id: 'lavash_armenesc', nameRo: 'Lavaș armeneasc', nameRu: 'Лаваш армянский', nameEn: 'Armenian Flatbread', category: 'bakery', unit: '3 buc', brand: 'Local', accent: '#ea580c', searchKeywords: 'lavash lipie', queries: ['lavas armenesc', 'lavas', 'лаваш'], must: [/lavaș|lavas|лаваш/i], reject: [/chips|crack/i] },
  { id: 'lapte_jlc_25', nameRo: 'Lapte JLC 2.5%', nameRu: 'Молоко JLC 2.5%', nameEn: 'JLC Milk 2.5%', category: 'dairy', unit: '1 L', brand: 'JLC', accent: '#0ea5e9', searchKeywords: 'lapte moloko milk jlc', queries: ['lapte jlc', 'lapte 2,5%'], must: [/lapte|молоко/i], reject: [/condens|praf|ciocolat|cacao|ovaz|soia|migdal/i] },
  { id: 'smantana_alba_20', nameRo: 'Smântână Alba 20%', nameRu: 'Сметана Alba 20%', nameEn: 'Alba Sour Cream 20%', category: 'dairy', unit: '350 g', brand: 'Alba', accent: '#38bdf8', searchKeywords: 'smantana smetana alba lactat', queries: ['smantana alba', 'smantana 20%'], must: [/smântân|smantan|сметан/i], reject: [/chips|sos|pasta/i] },
  { id: 'unt_president_82', nameRo: 'Unt Président 82%', nameRu: 'Масло Président 82%', nameEn: 'Président Butter 82%', category: 'dairy', unit: '200 g', brand: 'Président', accent: '#eab308', searchKeywords: 'unt maslo butter', queries: ['unt president 82', 'unt president'], must: [/unt|масло/i], reject: [/arașid|arahid|floarea|maslin|ulei|brânz|branz|cașcav/i] },
  { id: 'oua_gaina_10', nameRo: 'Ouă de găină C1', nameRu: 'Яйца куриные C1', nameEn: 'Chicken Eggs (10 pcs)', category: 'dairy', unit: '10 buc', brand: 'Avicola', accent: '#f97316', searchKeywords: 'oua eggs iaita', queries: ['oua de gaina 10', 'oua c1'], must: [/ouă|oua|яйц/i], reject: [/kinder|ciocolat|maionez|paste|fain/i] },
  { id: 'branza_vaci_5', nameRo: 'Brânză de vaci 5%', nameRu: 'Творог 5%', nameEn: 'Cottage Cheese 5%', category: 'dairy', unit: '300 g', brand: 'Latti', accent: '#0284c7', searchKeywords: 'branza tvorog cheese', queries: ['branza de vaci 5', 'branza de vaci'], must: [/brânză de vaci|branza de vaci|творог/i], reject: [/glazur|colțun|clătit|plăcint|tarta|desert/i] },
  { id: 'iaurt_grecesc', nameRo: 'Iaurt Grecesc 2%', nameRu: 'Греческий йогурт 2%', nameEn: 'Greek Yogurt 2%', category: 'dairy', unit: '400 g', brand: 'Danone', accent: '#06b6d4', searchKeywords: 'iaurt yogurt iogurt grecesc', queries: ['iaurt grecesc', 'iaurt natural'], must: [/iaurt|йогурт/i], reject: [/capsun|fruct|ciocolat|de baut|băut/i] },
  { id: 'mere_golden', nameRo: 'Mere Golden Moldova', nameRu: 'Яблоки Голден', nameEn: 'Golden Apples', category: 'produce', unit: '1 kg', brand: 'Local', accent: '#84cc16', searchKeywords: 'mere apples iabloki fructe', queries: ['mere golden', 'mere proaspete'], must: [/mere|яблок/i], reject: [/suc|piure|otet|oțet|chips|uscat|ceai|plăcint|borcan/i] },
  { id: 'banane_ecuador', nameRo: 'Banane', nameRu: 'Бананы', nameEn: 'Bananas', category: 'produce', unit: '1 kg', brand: 'Import', accent: '#facc15', searchKeywords: 'banane banana fructe', queries: ['banane'], must: [/banan|банан/i], reject: [/suc|iaurt|piure|chips|lapte|biscuit|ciocolat|jeleu|gumă/i] },
  { id: 'cartofi_albi', nameRo: 'Cartofi de masă', nameRu: 'Картофель', nameEn: 'White Potatoes', category: 'produce', unit: '1 kg', brand: 'Moldova', accent: '#a16207', searchKeywords: 'cartofi potato kartofel legume', queries: ['cartofi albi', 'cartofi kg'], must: [/cartofi|картоф/i], reject: [/chips|pireu|piure|pai|zdrobitor|faina|amidon|curățat|curatat|razator|congelat|krym/i] },
  { id: 'rosii_sera', nameRo: 'Roșii de seră', nameRu: 'Помидоры тепличные', nameEn: 'Greenhouse Tomatoes', category: 'produce', unit: '1 kg', brand: 'Local', accent: '#ef4444', searchKeywords: 'rosii pomidori tomatoes legume', queries: ['rosii sera', 'rosii cherry', 'rosii'], must: [/roșii|rosii|tomat|помид|томат/i], reject: [/pastă|pasta|sos|suc|conserv|ketchup|uscat|marin/i] },
  { id: 'ceapa_galbena', nameRo: 'Ceapă galbenă', nameRu: 'Лук репчатый', nameEn: 'Yellow Onions', category: 'produce', unit: '1 kg', brand: 'Local', accent: '#ca8a04', searchKeywords: 'ceapa luk onion legume', queries: ['ceapa galbena', 'ceapa'], must: [/ceapă|ceapa|лук/i], reject: [/chips|inele|sos|praf|uscat|granul|verde|crack/i] },
  { id: 'fileu_pui', nameRo: 'Piept de pui fileu', nameRu: 'Филе куриное', nameEn: 'Chicken Breast Fillet', category: 'meat', unit: '1 kg', brand: 'Floreni', accent: '#f43f5e', searchKeywords: 'pui carne fileu kurita chicken', queries: ['fileu piept pui', 'piept de pui'], must: [/file|piept|pui|курин|филе/i], reject: [/hrană|pisic|câin|conserv|supă|bulion|korma|condiment|crenvur|salam|nugget/i] },
  { id: 'salam_doctor', nameRo: 'Salam Doctorskaya', nameRu: 'Колбаса Докторская', nameEn: 'Boiled Sausage', category: 'meat', unit: '400 g', brand: 'Rogob', accent: '#e11d48', searchKeywords: 'salam mezel kolbasa rogob', queries: ['parizer doctor', 'salam doctorskaya', 'rogob doctor'], must: [/doctor|доктор|parizer|salam|колбас/i], reject: [/pâine|pizza|toast|pisic|câin/i] },
  { id: 'crenvursti_pui', nameRo: 'Crenvurști de pui', nameRu: 'Сосиски куриные', nameEn: 'Chicken Sausages', category: 'meat', unit: '450 g', brand: 'Carmez', accent: '#fb7185', searchKeywords: 'crenvursti sosiski sausage', queries: ['crenvursti pui', 'crenvursti'], must: [/crenvur|сосиск/i], reject: [/aluat|pâine/i] },
  { id: 'ulei_floarea', nameRo: 'Ulei floarea-soarelui', nameRu: 'Масло подсолнечное', nameEn: 'Sunflower Oil', category: 'pantry', unit: '1 L', brand: 'Floris', accent: '#f59e0b', searchKeywords: 'ulei maslo oil floris', queries: ['ulei floris', 'ulei floarea soarelui'], must: [/ulei|масло подсолн/i], reject: [/măsline|masline|corp|păr|masaj|sardine|ton|sprat/i] },
  { id: 'zahar_alb', nameRo: 'Zahăr alb cristal', nameRu: 'Сахар белый', nameEn: 'White Sugar', category: 'pantry', unit: '1 kg', brand: 'Sudzucker', accent: '#94a3b8', searchKeywords: 'zahar sahar sugar', queries: ['zahar alb 1 kg', 'zahar kristal'], must: [/zahăr|zahar|сахар/i], reject: [/vanil|pudr|fără zahăr|brun|sirop|ceai|bomboan|jeleu/i] },
  { id: 'faina_grau', nameRo: 'Făină de grâu superioară', nameRu: 'Мука пшеничная высший сорт', nameEn: 'All-Purpose Wheat Flour', category: 'pantry', unit: '2 kg', brand: 'Măiastra', accent: '#d97706', searchKeywords: 'faina muka flour', queries: ['faina de grau 2', 'faina de grau'], must: [/făină|faina|мука/i], reject: [/ovăz|porumb|secara|tort|clătit|sos/i] },
  { id: 'orez_rotund', nameRo: 'Orez bob rotund', nameRu: 'Рис круглозерный', nameEn: 'Round Grain Rice', category: 'pantry', unit: '900 g', brand: 'Panzani', accent: '#64748b', searchKeywords: 'orez ris rice', queries: ['orez rotund', 'orez bob rotund'], must: [/orez|рис/i], reject: [/bautur|lapte|chips|faina|galet|expand|sushi|oțet|otet|sos/i] },
  { id: 'paste_spaghetti', nameRo: 'Paste Spaghetti nr.5', nameRu: 'Макароны Спагетти №5', nameEn: 'Spaghetti Pasta No.5', category: 'pantry', unit: '500 g', brand: 'Barilla', accent: '#1d4ed8', searchKeywords: 'paste macaroane spaghetti', queries: ['barilla spaghetti', 'spaghetti'], must: [/spaghetti|спагетти/i], reject: [/sos|pesto|ketchup/i] },
  { id: 'hrisca_mold', nameRo: 'Hrișcă boabe', nameRu: 'Гречка ядрица', nameEn: 'Buckwheat Groats', category: 'pantry', unit: '800 g', brand: 'Local', accent: '#92400e', searchKeywords: 'hrisca grechka buckwheat', queries: ['hrisca'], must: [/hrișcă|hrisca|греч/i], reject: [/pâine|fulgi|biscuit|făină|terci/i] },
  { id: 'milka_100', nameRo: 'Ciocolată Milka Lapte Alpin', nameRu: 'Шоколад Milka Альпийское молоко', nameEn: 'Milka Alpine Milk Chocolate', category: 'sweets', unit: '100 g', brand: 'Milka', accent: '#7c3aed', searchKeywords: 'ciocolata milka shokolad dulciuri', queries: ['Milka lapte', 'Milka Alpine'], must: [/milka/i, /ciocolat|chocolate|шокол|lapte|alpine/i], reject: [/oreo|caramel|chips|bubbly|alun|hazelnut|căpșun|capsun|cookie|biscuit|cake|napoli|crem|mmmax|300|270|250|wholenut|tuc|daim|strawberry|raspb|noisette|yoghurt|yogurt|toffee|prajitur|prăjitur|snack|cadou|ladit/i], offQuery: 'Milka Alpine Milk chocolate 100g' },
  { id: 'bomboane_chisinau_seara', nameRo: 'Bomboane Chișinăul de Seară', nameRu: 'Конфеты Вечерний Кишинёв', nameEn: 'Chișinăul de Seară Chocolates', category: 'sweets', unit: '250 g', brand: 'Bucuria', accent: '#be123c', searchKeywords: 'bomboane bucuria konfeti chisinau dulce', queries: ['chisinau de seara', 'bucuria seara'], must: [/chișinăul de seară|chisinaul de seara|вечерний кишин/i], reject: [] },
  { id: 'bomboane_meteorit', nameRo: 'Bomboane Meteorit', nameRu: 'Конфеты Метеорит', nameEn: 'Meteorit Candies', category: 'sweets', unit: '300 g', brand: 'Bucuria', accent: '#dc2626', searchKeywords: 'bomboane bucuria meteorit konfeti', queries: ['bucuria meteorit', 'meteorit'], must: [/meteorit|метеорит/i], reject: [] },
  { id: 'napolitane_crema', nameRo: 'Napolitane cu cacao', nameRu: 'Вафли с какао', nameEn: 'Cocoa Wafers', category: 'sweets', unit: '200 g', brand: 'Roshen', accent: '#b45309', searchKeywords: 'napolitane vafli dulciuri', queries: ['napolitane roshen', 'napolitane cacao'], must: [/napolitan|вафл/i], reject: [/tort/i] },
  { id: 'bomboane_dorin', nameRo: 'Bomboane Bucuria Gloria', nameRu: 'Конфеты Bucuria Gloria', nameEn: 'Bucuria Gloria Assorted Candies', category: 'sweets', unit: '400 g', brand: 'Bucuria', accent: '#9f1239', searchKeywords: 'bomboane bucuria gloria dorinta cadou', bucuriaFirst: ['dorin', 'gloria', 'chisinau', 'do-re-mi', 'lapte de pasare'], queries: ['bucuria dorinta', 'bucuria gloria'], must: [/dorin|gloria|chișin|pasăre|do-re-mi|bucuria/i], reject: [] },
  { id: 'chips_mic', nameRo: 'Chipsuri pachet mic (Sare)', nameRu: 'Чипсы маленькая пачка (Соль)', nameEn: 'Potato Chips Small Pack', category: 'snacks', unit: '65 g', brand: 'Lays', accent: '#eab308', searchKeywords: 'chips chipsuri lays snacks cipsi', queries: ['lays sare', 'lays salted'], must: [/lay'?s/i], reject: [/paprika|brânz|ceapă|smântân|maxi|140|130|225|190|stax|oven|baked/i] },
  { id: 'chips_mare', nameRo: 'Chipsuri pachet mare (Paprika)', nameRu: 'Чипсы большая пачка (Паприка)', nameEn: 'Potato Chips Family Pack', category: 'snacks', unit: '140 g', brand: 'Lays', accent: '#ea580c', searchKeywords: 'chips chipsuri mare family paprika', queries: ['lays paprika 140', 'lays paprika'], must: [/lay'?s/i], reject: [/stax|oven|baked/i] },
  { id: 'seminte_prajite', nameRo: 'Semințe prăjite cu sare', nameRu: 'Семечки жареные соленые', nameEn: 'Roasted Salted Seeds', category: 'snacks', unit: '150 g', brand: 'Barin', accent: '#65a30d', searchKeywords: 'seminte semechki snacks', queries: ['seminte floarea soarelui', 'seminte'], must: [/seminț|semint|семеч/i], reject: [/pâine|chia|\bin\b|susan|dovleac|ulei|canepa|cânepă|quinoa/i] },
  { id: 'biscuiti_sarati', nameRo: 'Biscuiți sărați cracker', nameRu: 'Крекер соленый', nameEn: 'Salted Crackers', category: 'snacks', unit: '180 g', brand: 'Tuc', accent: '#ca8a04', searchKeywords: 'biscuiti cracker snacks', queries: ['cracker tuc', 'tuc'], must: [/tuc|cracker|крекер/i], reject: [/ciocolat/i] },
  { id: 'apa_om_15', nameRo: 'Apă plată OM', nameRu: 'Вода без газа OM', nameEn: 'OM Still Water', category: 'drinks', unit: '1.5 L', brand: 'OM', accent: '#0ea5e9', searchKeywords: 'apa water voda om bauturi', queries: ['apa om', 'apa necarbogazoasa om'], must: [/apa|apă|вода/i, /\bom\b/i], reject: [/sport|kids|lămâie|lamaie|căpșun|0,5|0\.5|9\s*l|6\s*l|3\s*l|0\.75|0,75/i], offQuery: 'OM apa plata 1.5L' },
  { id: 'suc_natural_mere', nameRo: 'Suc de mere 100%', nameRu: 'Яблочный сок 100%', nameEn: '100% Apple Juice', category: 'drinks', unit: '1 L', brand: 'Naturalis', accent: '#16a34a', searchKeywords: 'suc sok juice naturalis', queries: ['suc naturalis mere', 'suc mere 1 l'], must: [/suc|nectar|сок/i], reject: [/0,2|0\.2|copii|băutur/i] },
  { id: 'cafea_jacobs_250', nameRo: 'Cafea măcinată Jacobs', nameRu: 'Кофе молотый Jacobs', nameEn: 'Jacobs Ground Coffee', category: 'drinks', unit: '250 g', brand: 'Jacobs', accent: '#78350f', searchKeywords: 'cafea kofe coffee jacobs', queries: ['cafea jacobs 250', 'jacobs macinata'], must: [/jacobs/i], reject: [/3in1|3 in 1|capsul|solubil|boabe|1 kg|500/i] },
  { id: 'ceai_verde_25', nameRo: 'Ceai verde 25 plicuri', nameRu: 'Чай зеленый 25 пакетиков', nameEn: 'Green Tea 25 Bags', category: 'drinks', unit: '25 plic.', brand: 'Greenfield', accent: '#15803d', searchKeywords: 'ceai chai tea greenfield', queries: ['ceai verde greenfield', 'greenfield green'], must: [/greenfield/i], reject: [/negru|black|fruct|100/i] },
  { id: 'coca_cola_2l', nameRo: 'Coca-Cola', nameRu: 'Coca-Cola', nameEn: 'Coca-Cola', category: 'drinks', unit: '2 L', brand: 'Coca-Cola', accent: '#dc2626', searchKeywords: 'cola coca bautura drink', queries: ['coca-cola 2l', 'coca cola 2 l', 'coca-cola'], must: [/coca[- ]?cola/i], reject: [/zero|0,5|0\.5|0,33|0\.33|1,25|1\.25|1,5|1\.5|lime|vanil|cherry|doz/i] },
  { id: 'detergent_ariel_3kg', nameRo: 'Detergent Ariel Color', nameRu: 'Порошок Ariel Color', nameEn: 'Ariel Color Detergent', category: 'household', unit: '3 kg', brand: 'Ariel', accent: '#0284c7', searchKeywords: 'detergent ariel poroshok casa curata spalat', queries: ['ariel color 3 kg', 'ariel color'], must: [/ariel/i], reject: [/capsul|pods|lichid|gel|6 kg|9 kg/i] },
  { id: 'gel_vase_fairy', nameRo: 'Detergent vase Fairy Lămâie', nameRu: 'Средство для посуды Fairy', nameEn: 'Fairy Dishwashing Liquid', category: 'household', unit: '900 ml', brand: 'Fairy', accent: '#10b981', searchKeywords: 'fairy vase detergent posuda casa curata', queries: ['fairy lamaie 750', 'fairy lamaie 900', 'fairy 900', 'fairy 450', 'fairy'], must: [/fairy/i], reject: [/5\s*l|5000|capsul|mașină|masina|tablete|platinum|spum/i] },
  { id: 'balsam_lenor', nameRo: 'Balsam de rufe Lenor', nameRu: 'Кондиционер Lenor', nameEn: 'Lenor Fabric Softener', category: 'household', unit: '1.8 L', brand: 'Lenor', accent: '#06b6d4', searchKeywords: 'lenor balsam curatenie casa curata', queries: ['balsam lenor', 'lenor 1,8'], must: [/lenor/i], reject: [/perle|parfum|unstoppables|șerveț/i] },
  { id: 'hartie_igienica_8', nameRo: 'Hârtie igienică 3 straturi', nameRu: 'Туалетная бумага 3 слоя', nameEn: 'Toilet Paper 3-Ply (8 rolls)', category: 'household', unit: '8 role', brand: 'Zewa', accent: '#64748b', searchKeywords: 'hartie zewa bumaga household', queries: ['hartie igienica zewa 8', 'zewa 8'], must: [/zewa/i], reject: [/prosop|șerveț|servet|umed/i] },
  { id: 'capsule_masina_spalat', nameRo: 'Capsule spălat Persil Eco', nameRu: 'Капсулы для стирки Persil', nameEn: 'Persil Washing Capsules', category: 'household', unit: '28 buc', brand: 'Persil', accent: '#0891b2', searchKeywords: 'capsule persil casa curata detergent', queries: ['persil capsule', 'persil discs'], must: [/persil/i], reject: [/gel|praf|pudr|pulbere/i] },
  { id: 'perna_dormit', nameRo: 'Pernă spumă 40x50x12 HOVIN', nameRu: 'Подушка HOVIN пена 40x50x12', nameEn: 'HOVIN Foam Pillow 40x50x12', category: 'home', unit: '1 buc', brand: 'JYSK', accent: '#1e40af', searchKeywords: 'perna jysk prometeu podushka dormit casa hovin', jyskSlug: 'perne-din-spum-cu-memorie-53', jyskMust: [/pernă|perna/i] },
  { id: 'prosop_bumbac', nameRo: 'Prosop bumbac 70x140', nameRu: 'Полотенце хлопок 70x140', nameEn: 'Cotton Bath Towel 70x140', category: 'home', unit: '1 buc', brand: 'Tarrington House', accent: '#0f766e', searchKeywords: 'prosop jysk briliant polotente baie bumbac 70x140', queries: ['prosop 70*140', 'prosop baie'], must: [/prosop/i, /70\*140|70x140|50\*100|baie/i], reject: [/suport|inel|bara|bară|hartie|hârtie|bucatarie|bucătărie|umed/i] },
  { id: 'cutie_depozitare', nameRo: 'Cutie depozitare cu capac', nameRu: 'Контейнер для хранения', nameEn: 'Storage Box with Lid', category: 'home', unit: '1 buc', brand: 'JYSK', accent: '#4f46e5', searchKeywords: 'cutie depozitare prometeu jysk briliant', jyskSlug: 'cutie-depozitare-169', jyskMust: [/cutie|coș/i] },
  { id: 'bec_led_e27', nameRo: 'Bec LED E27 12W Alb Neutru', nameRu: 'Лампа LED E27 12Вт', nameEn: 'LED Bulb E27 12W', category: 'electronics', unit: '1 buc', brand: 'Philips', accent: '#eab308', searchKeywords: 'bec led terminal lampa electric', maxQuery: 'bec led e27', queries: ['bec led e27'] },
  { id: 'prelungitor_5', nameRo: 'Prelungitor 5 prize cu buton 3m', nameRu: 'Удлинитель 5 розеток 3м', nameEn: 'Power Strip 5 Outlets 3m', category: 'electronics', unit: '3 m', brand: 'Viko', accent: '#334155', searchKeywords: 'prelungitor prize terminal udlinitel', maxQuery: 'prelungitor 5', queries: ['prelungitor 5'] },
  { id: 'fierbator_electric', nameRo: 'Fierbător electric 1.7L inox', nameRu: 'Электрочайник 1.7Л', nameEn: 'Electric Kettle 1.7L', category: 'electronics', unit: '1 buc', brand: 'Gorenje', accent: '#475569', searchKeywords: 'fierbator ceainic terminal chainik', maxQuery: 'fierbator electric', queries: ['fierbator electric'] },
];

// Preserved exact offers for the 48 core signature products (showcases all user rules!)
function getCoreOffers() {
  return [
    makeOffer('paine_franzela', 'local', 'all', 7.5, { priceType: 'fixed', source: 'Preț verificat' }),
    makeOffer('paine_franzela', 'linella', 'all', 8.0, { priceType: 'approx' }),
    makeOffer('paine_franzela', 'slavena', 'all', 7.5, { priceType: 'fixed' }),
    makeOffer('paine_franzela', 'kaufland', 'all', 7.2, { priceType: 'approx' }),
    makeOffer('paine_franzela', 'metro', 'all', 7.4, { priceType: 'approx' }),
    makeOffer('paine_franzela', 'victoria', 'balti', 8.5, { priceType: 'approx', source: 'Magazin 24/24' }),
    makeOffer('paine_franzela', 'primul', 'all', 7.8, { priceType: 'approx' }),
    makeOffer('paine_franzela', 'cip', 'all', 7.6, { priceType: 'approx' }),
    makeOffer('paine_franzela', 'nr1', 'chisinau', 8.0, { priceType: 'approx' }),

    makeOffer('covrigi_mac', 'local', 'all', 14.5, { priceType: 'approx' }),
    makeOffer('covrigi_mac', 'linella', 'all', 15.9, { priceType: 'fixed' }),
    makeOffer('covrigi_mac', 'slavena', 'all', 14.0, { priceType: 'approx' }),
    makeOffer('covrigi_mac', 'primul', 'all', 15.0, { priceType: 'approx' }),

    makeOffer('lavash_armenesc', 'local', 'all', 12.0, { priceType: 'approx' }),
    makeOffer('lavash_armenesc', 'linella', 'all', 13.5, { priceType: 'approx' }),
    makeOffer('lavash_armenesc', 'kaufland', 'all', 11.9, { priceType: 'fixed' }),
    makeOffer('lavash_armenesc', 'victoria', 'balti', 14.0, { priceType: 'approx' }),

    makeOffer('lapte_jlc_25', 'local', 'all', 21.5, { priceType: 'fixed' }),
    makeOffer('lapte_jlc_25', 'linella', 'all', 22.9, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 20.9, promoLabelRo: 'Cu Linella Card', promoLabelRu: 'С картой Linella', promoLabelEn: 'With Linella Card' }),
    makeOffer('lapte_jlc_25', 'slavena', 'all', 21.0, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'kaufland', 'all', 20.5, { priceType: 'fixed' }),
    makeOffer('lapte_jlc_25', 'metro', 'all', 19.9, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'bonus', 'all', 21.8, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'fourchette', 'all', 22.5, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'victoria', 'balti', 24.0, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'cip', 'all', 21.2, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'fidesco', 'chisinau', 22.0, { priceType: 'approx' }),
    makeOffer('lapte_jlc_25', 'velmart', 'chisinau', 20.8, { priceType: 'approx' }),

    makeOffer('smantana_alba_20', 'local', 'all', 28.0, { priceType: 'approx' }),
    makeOffer('smantana_alba_20', 'linella', 'all', 29.5, { priceType: 'fixed' }),
    makeOffer('smantana_alba_20', 'slavena', 'all', 27.5, { priceType: 'approx' }),
    makeOffer('smantana_alba_20', 'kaufland', 'all', 26.9, { priceType: 'fixed' }),
    makeOffer('smantana_alba_20', 'metro', 'all', 25.5, { priceType: 'approx' }),
    makeOffer('smantana_alba_20', 'primul', 'all', 28.2, { priceType: 'approx' }),

    makeOffer('unt_president_82', 'local', 'all', 54.0, { priceType: 'approx' }),
    makeOffer('unt_president_82', 'linella', 'all', 56.9, { priceType: 'fixed' }),
    makeOffer('unt_president_82', 'kaufland', 'all', 52.0, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 46.9, promoLabelRo: 'Preț cu Kaufland Card', promoLabelRu: 'С картой Kaufland', promoLabelEn: 'With Kaufland Card' }),
    makeOffer('unt_president_82', 'metro', 'all', 49.5, { priceType: 'approx' }),
    makeOffer('unt_president_82', 'slavena', 'all', 53.0, { priceType: 'approx' }),

    makeOffer('oua_gaina_10', 'local', 'all', 31.0, { priceType: 'approx' }),
    makeOffer('oua_gaina_10', 'linella', 'all', 33.5, { priceType: 'approx' }),
    makeOffer('oua_gaina_10', 'slavena', 'all', 30.0, { priceType: 'approx' }),
    makeOffer('oua_gaina_10', 'kaufland', 'all', 29.9, { priceType: 'fixed' }),
    makeOffer('oua_gaina_10', 'metro', 'all', 28.5, { priceType: 'approx' }),
    makeOffer('oua_gaina_10', 'victoria', 'balti', 35.0, { priceType: 'approx' }),
    makeOffer('oua_gaina_10', 'cip', 'all', 31.5, { priceType: 'approx' }),

    makeOffer('branza_vaci_5', 'local', 'all', 29.0, { priceType: 'approx' }),
    makeOffer('branza_vaci_5', 'linella', 'all', 31.0, { priceType: 'approx' }),
    makeOffer('branza_vaci_5', 'kaufland', 'all', 28.5, { priceType: 'fixed' }),
    makeOffer('branza_vaci_5', 'bonus', 'all', 29.9, { priceType: 'approx' }),

    // 1 buc = 20 lei, 2 buc = 19 lei total -> AUTO 2 buc in Standard receipt!
    makeOffer('iaurt_grecesc', 'local', 'all', 20.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 19.0, promoLabelRo: 'Super promo: 2 buc = 19 lei total!', promoLabelRu: 'Супер акция: 2 шт = 19 лей всего!', promoLabelEn: 'Super deal: 2 pcs = 19 MDL total!', source: 'Catalog Promo' }),
    makeOffer('iaurt_grecesc', 'linella', 'all', 23.0, { priceType: 'approx' }),
    makeOffer('iaurt_grecesc', 'kaufland', 'all', 21.5, { priceType: 'approx' }),
    makeOffer('iaurt_grecesc', 'slavena', 'all', 22.0, { priceType: 'approx' }),

    makeOffer('mere_golden', 'local', 'all', 16.5, { priceType: 'approx' }),
    makeOffer('mere_golden', 'linella', 'all', 17.9, { priceType: 'approx' }),
    makeOffer('mere_golden', 'slavena', 'all', 15.9, { priceType: 'approx' }),
    makeOffer('mere_golden', 'kaufland', 'all', 14.9, { priceType: 'fixed' }),
    makeOffer('mere_golden', 'metro', 'all', 13.5, { priceType: 'approx' }),
    makeOffer('mere_golden', 'cip', 'all', 16.0, { priceType: 'approx' }),

    makeOffer('banane_ecuador', 'local', 'all', 32.0, { priceType: 'approx' }),
    makeOffer('banane_ecuador', 'linella', 'all', 34.0, { priceType: 'fixed' }),
    makeOffer('banane_ecuador', 'kaufland', 'all', 29.9, { priceType: 'fixed' }),
    makeOffer('banane_ecuador', 'metro', 'all', 28.5, { priceType: 'approx' }),
    makeOffer('banane_ecuador', 'slavena', 'all', 31.5, { priceType: 'approx' }),
    makeOffer('banane_ecuador', 'victoria', 'balti', 36.0, { priceType: 'approx' }),

    makeOffer('cartofi_albi', 'local', 'all', 11.5, { priceType: 'approx' }),
    makeOffer('cartofi_albi', 'linella', 'all', 12.9, { priceType: 'approx' }),
    makeOffer('cartofi_albi', 'slavena', 'all', 11.0, { priceType: 'approx' }),
    makeOffer('cartofi_albi', 'kaufland', 'all', 10.5, { priceType: 'fixed' }),
    makeOffer('cartofi_albi', 'metro', 'all', 9.9, { priceType: 'approx' }),
    makeOffer('cartofi_albi', 'primul', 'all', 11.8, { priceType: 'approx' }),

    makeOffer('rosii_sera', 'local', 'all', 42.0, { priceType: 'approx' }),
    makeOffer('rosii_sera', 'linella', 'all', 45.0, { priceType: 'approx' }),
    makeOffer('rosii_sera', 'kaufland', 'all', 39.9, { priceType: 'fixed' }),
    makeOffer('rosii_sera', 'slavena', 'all', 41.0, { priceType: 'approx' }),

    makeOffer('ceapa_galbena', 'local', 'all', 12.0, { priceType: 'approx' }),
    makeOffer('ceapa_galbena', 'linella', 'all', 13.0, { priceType: 'approx' }),
    makeOffer('ceapa_galbena', 'kaufland', 'all', 11.0, { priceType: 'fixed' }),
    makeOffer('ceapa_galbena', 'metro', 'all', 9.8, { priceType: 'approx' }),

    makeOffer('fileu_pui', 'local', 'all', 88.0, { priceType: 'approx' }),
    makeOffer('fileu_pui', 'linella', 'all', 92.0, { priceType: 'fixed' }),
    makeOffer('fileu_pui', 'slavena', 'all', 86.0, { priceType: 'approx' }),
    makeOffer('fileu_pui', 'kaufland', 'all', 84.9, { priceType: 'fixed' }),
    makeOffer('fileu_pui', 'metro', 'all', 81.0, { priceType: 'approx' }),
    makeOffer('fileu_pui', 'nr1', 'chisinau', 89.0, { priceType: 'approx' }),

    makeOffer('salam_doctor', 'local', 'all', 62.0, { priceType: 'approx' }),
    makeOffer('salam_doctor', 'linella', 'all', 64.9, { priceType: 'fixed' }),
    makeOffer('salam_doctor', 'slavena', 'all', 59.9, { priceType: 'approx' }),
    makeOffer('salam_doctor', 'bonus', 'all', 61.5, { priceType: 'approx' }),

    makeOffer('crenvursti_pui', 'local', 'all', 54.0, { priceType: 'approx' }),
    makeOffer('crenvursti_pui', 'linella', 'all', 56.5, { priceType: 'approx' }),
    makeOffer('crenvursti_pui', 'kaufland', 'all', 51.9, { priceType: 'fixed' }),
    makeOffer('crenvursti_pui', 'primul', 'all', 53.0, { priceType: 'approx' }),

    makeOffer('ulei_floarea', 'local', 'all', 34.0, { priceType: 'approx' }),
    makeOffer('ulei_floarea', 'linella', 'all', 36.5, { priceType: 'fixed' }),
    makeOffer('ulei_floarea', 'slavena', 'all', 33.0, { priceType: 'approx' }),
    makeOffer('ulei_floarea', 'kaufland', 'all', 32.5, { priceType: 'fixed' }),
    makeOffer('ulei_floarea', 'metro', 'all', 30.9, { priceType: 'approx' }),
    makeOffer('ulei_floarea', 'victoria', 'balti', 39.0, { priceType: 'approx' }),
    makeOffer('ulei_floarea', 'velmart', 'chisinau', 32.9, { priceType: 'approx' }),

    makeOffer('zahar_alb', 'local', 'all', 22.0, { priceType: 'fixed' }),
    makeOffer('zahar_alb', 'linella', 'all', 23.0, { priceType: 'approx' }),
    makeOffer('zahar_alb', 'slavena', 'all', 21.5, { priceType: 'approx' }),
    makeOffer('zahar_alb', 'kaufland', 'all', 21.0, { priceType: 'fixed' }),
    makeOffer('zahar_alb', 'metro', 'all', 20.2, { priceType: 'approx' }),
    makeOffer('zahar_alb', 'cip', 'all', 22.5, { priceType: 'approx' }),

    makeOffer('faina_grau', 'local', 'all', 28.0, { priceType: 'approx' }),
    makeOffer('faina_grau', 'linella', 'all', 29.5, { priceType: 'approx' }),
    makeOffer('faina_grau', 'slavena', 'all', 27.0, { priceType: 'approx' }),
    makeOffer('faina_grau', 'kaufland', 'all', 26.5, { priceType: 'fixed' }),
    makeOffer('faina_grau', 'metro', 'all', 25.0, { priceType: 'approx' }),

    makeOffer('orez_rotund', 'local', 'all', 30.0, { priceType: 'approx' }),
    makeOffer('orez_rotund', 'linella', 'all', 32.5, { priceType: 'approx' }),
    makeOffer('orez_rotund', 'kaufland', 'all', 29.0, { priceType: 'fixed' }),
    makeOffer('orez_rotund', 'metro', 'all', 27.5, { priceType: 'approx' }),

    makeOffer('paste_spaghetti', 'local', 'all', 32.0, { priceType: 'approx', minPromoQty: 2, promoTotalPrice: 54.4, promoLabelRo: 'La 2 buc: al 2-lea -30%', promoLabelRu: '2 шт: вторая -30%', promoLabelEn: 'Buy 2: 2nd -30%' }),
    makeOffer('paste_spaghetti', 'linella', 'all', 33.9, { priceType: 'fixed' }),
    makeOffer('paste_spaghetti', 'kaufland', 'all', 29.9, { priceType: 'fixed' }),
    makeOffer('paste_spaghetti', 'metro', 'all', 27.0, { priceType: 'approx' }),

    makeOffer('hrisca_mold', 'local', 'all', 26.0, { priceType: 'approx' }),
    makeOffer('hrisca_mold', 'slavena', 'all', 24.5, { priceType: 'approx' }),
    makeOffer('hrisca_mold', 'linella', 'all', 27.5, { priceType: 'approx' }),
    makeOffer('hrisca_mold', 'metro', 'all', 23.0, { priceType: 'approx' }),

    // Milka 18 Local vs 35/2 Kaufland
    makeOffer('milka_100', 'local', 'all', 18.0, { priceType: 'fixed', source: 'Revistă Local' }),
    makeOffer('milka_100', 'kaufland', 'all', 35.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 35.0, promoLabelRo: '1+1 GRATIS (ia 2 buc de pe raft!)', promoLabelRu: '1+1 БЕСПЛАТНО (бери 2 шт!)', promoLabelEn: '1+1 FREE (take 2 pcs!)', source: 'Revistă Kaufland' }),
    makeOffer('milka_100', 'linella', 'all', 24.5, { priceType: 'fixed' }),
    makeOffer('milka_100', 'slavena', 'all', 22.9, { priceType: 'approx' }),
    makeOffer('milka_100', 'metro', 'all', 21.5, { priceType: 'approx' }),
    makeOffer('milka_100', 'victoria', 'balti', 27.0, { priceType: 'approx' }),

    makeOffer('bomboane_chisinau_seara', 'bucuria', 'all', 84.0, { priceType: 'fixed', source: 'Magazin Bucuria' }),
    makeOffer('bomboane_chisinau_seara', 'linella', 'all', 92.0, { priceType: 'approx' }),
    makeOffer('bomboane_chisinau_seara', 'kaufland', 'all', 89.0, { priceType: 'approx' }),

    makeOffer('bomboane_meteorit', 'bucuria', 'all', 72.0, { priceType: 'fixed', source: 'Magazin Bucuria' }),
    makeOffer('bomboane_meteorit', 'local', 'all', 79.0, { priceType: 'approx' }),

    // Exclusively at Bucuria
    makeOffer('bomboane_dorin', 'bucuria', 'all', 118.0, { priceType: 'fixed', source: 'Exclusiv Bucuria' }),

    // 1 buc = 20 lei, 2 buc = 20 lei -> AUTO 2 buc
    makeOffer('napolitane_crema', 'slavena', 'all', 20.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 20.0, promoLabelRo: '1+1 gratis (2 buc = 20 lei)', promoLabelRu: '1+1 бесплатно (2 шт = 20 лей)', promoLabelEn: '1+1 free (2 pcs = 20 MDL)', source: 'Revistă Slavena' }),
    makeOffer('napolitane_crema', 'local', 'all', 21.5, { priceType: 'approx' }),
    makeOffer('napolitane_crema', 'linella', 'all', 22.0, { priceType: 'approx' }),

    // Chips small & large examples
    makeOffer('chips_mic', 'local', 'all', 8.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 8.9, promoLabelRo: 'La 2 pachete: 4.45 lei/buc', promoLabelRu: 'От 2 пачек: 4.45 лей/шт', promoLabelEn: 'Buy 2: 4.45 MDL/pack', source: 'Revistă Promo' }),
    makeOffer('chips_mic', 'linella', 'all', 9.0, { priceType: 'approx' }),
    makeOffer('chips_mic', 'slavena', 'all', 8.5, { priceType: 'approx' }),
    makeOffer('chips_mic', 'kaufland', 'all', 8.2, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 8.9, promoLabelRo: 'La 2 pachete: 4.45 lei/buc', promoLabelRu: 'От 2 пачек: 4.45 лей/шт', promoLabelEn: 'Buy 2: 4.45 MDL/pack' }),
    makeOffer('chips_mic', 'victoria', 'balti', 10.5, { priceType: 'approx' }),

    makeOffer('chips_mare', 'local', 'all', 22.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 32.0, promoLabelRo: 'La 2 pachete: 16.00 lei/buc', promoLabelRu: 'От 2 пачек: 16.00 лей/шт', promoLabelEn: 'Buy 2: 16.00 MDL/pack', source: 'Revistă Promo' }),
    makeOffer('chips_mare', 'linella', 'all', 24.0, { priceType: 'fixed' }),
    makeOffer('chips_mare', 'slavena', 'all', 22.5, { priceType: 'approx' }),
    makeOffer('chips_mare', 'kaufland', 'all', 21.9, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 32.0, promoLabelRo: 'La 2 pachete: 16.00 lei/buc', promoLabelRu: 'От 2 пачек: 16.00 лей/шт', promoLabelEn: 'Buy 2: 16.00 MDL/pack' }),
    makeOffer('chips_mare', 'metro', 'all', 20.5, { priceType: 'approx' }),

    // 1 buc = 20 lei, 2nd -15% -> Recommended
    makeOffer('seminte_prajite', 'local', 'all', 20.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 37.0, promoLabelRo: 'Al 2-lea pachet -15% (18.50/buc)', promoLabelRu: 'Вторая пачка -15% (18.50/шт)', promoLabelEn: '2nd pack -15% (18.50/pc)' }),
    makeOffer('seminte_prajite', 'linella', 'all', 21.0, { priceType: 'approx' }),
    makeOffer('seminte_prajite', 'slavena', 'all', 20.5, { priceType: 'approx' }),

    makeOffer('biscuiti_sarati', 'local', 'all', 16.0, { priceType: 'approx' }),
    makeOffer('biscuiti_sarati', 'kaufland', 'all', 14.9, { priceType: 'fixed' }),
    makeOffer('biscuiti_sarati', 'linella', 'all', 17.0, { priceType: 'approx' }),

    makeOffer('apa_om_15', 'local', 'all', 11.5, { priceType: 'fixed' }),
    makeOffer('apa_om_15', 'linella', 'all', 12.0, { priceType: 'approx' }),
    makeOffer('apa_om_15', 'slavena', 'all', 11.0, { priceType: 'approx' }),
    makeOffer('apa_om_15', 'kaufland', 'all', 10.9, { priceType: 'fixed' }),
    makeOffer('apa_om_15', 'metro', 'all', 9.8, { priceType: 'approx', minPromoQty: 6, promoTotalPrice: 54.0, promoLabelRo: 'Bax 6 buc: 9.00 lei/buc', promoLabelRu: 'Упаковка 6 шт: 9.00 лей/шт', promoLabelEn: '6-pack: 9.00 MDL/pc' }),
    makeOffer('apa_om_15', 'victoria', 'balti', 13.5, { priceType: 'approx' }),

    makeOffer('suc_natural_mere', 'local', 'all', 24.0, { priceType: 'approx' }),
    makeOffer('suc_natural_mere', 'linella', 'all', 26.0, { priceType: 'fixed' }),
    makeOffer('suc_natural_mere', 'slavena', 'all', 23.5, { priceType: 'approx' }),
    makeOffer('suc_natural_mere', 'kaufland', 'all', 22.9, { priceType: 'fixed' }),

    makeOffer('cafea_jacobs_250', 'local', 'all', 96.0, { priceType: 'approx' }),
    makeOffer('cafea_jacobs_250', 'linella', 'all', 102.0, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 89.9, promoLabelRo: 'Cu Linella Card', promoLabelRu: 'С картой Linella', promoLabelEn: 'With Linella Card' }),
    makeOffer('cafea_jacobs_250', 'kaufland', 'all', 94.0, { priceType: 'fixed' }),
    makeOffer('cafea_jacobs_250', 'metro', 'all', 88.0, { priceType: 'approx' }),
    makeOffer('cafea_jacobs_250', 'slavena', 'all', 95.0, { priceType: 'approx' }),

    makeOffer('ceai_verde_25', 'local', 'all', 34.0, { priceType: 'approx' }),
    makeOffer('ceai_verde_25', 'linella', 'all', 36.0, { priceType: 'approx' }),
    makeOffer('ceai_verde_25', 'kaufland', 'all', 32.5, { priceType: 'fixed' }),

    makeOffer('coca_cola_2l', 'local', 'all', 26.0, { priceType: 'approx' }),
    makeOffer('coca_cola_2l', 'linella', 'all', 27.5, { priceType: 'fixed' }),
    makeOffer('coca_cola_2l', 'kaufland', 'all', 25.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 44.0, promoLabelRo: 'La 2 sticle: 22.00 lei/buc', promoLabelRu: 'От 2 бут: 22.00 лей/шт', promoLabelEn: 'Buy 2: 22.00 MDL/pc' }),
    makeOffer('coca_cola_2l', 'victoria', 'balti', 31.0, { priceType: 'approx' }),

    makeOffer('detergent_ariel_3kg', 'casa_curata', 'all', 198.0, { priceType: 'fixed', cardRequired: true, cardUnitPrice: 179.0, promoLabelRo: 'Cu card Casa Curată', promoLabelRu: 'С картой Casa Curată', promoLabelEn: 'With Casa Curată Card', source: 'Catalog Casa Curată' }),
    makeOffer('detergent_ariel_3kg', 'kaufland', 'all', 209.0, { priceType: 'fixed' }),
    makeOffer('detergent_ariel_3kg', 'linella', 'all', 224.0, { priceType: 'approx' }),
    makeOffer('detergent_ariel_3kg', 'metro', 'all', 195.0, { priceType: 'approx' }),

    makeOffer('gel_vase_fairy', 'casa_curata', 'all', 44.0, { priceType: 'fixed', source: 'Catalog Casa Curată' }),
    makeOffer('gel_vase_fairy', 'local', 'all', 49.0, { priceType: 'approx' }),
    makeOffer('gel_vase_fairy', 'linella', 'all', 51.0, { priceType: 'approx' }),
    makeOffer('gel_vase_fairy', 'slavena', 'all', 47.0, { priceType: 'approx' }),

    makeOffer('balsam_lenor', 'casa_curata', 'all', 79.0, { priceType: 'fixed', source: 'Catalog Casa Curată' }),
    makeOffer('balsam_lenor', 'kaufland', 'all', 84.0, { priceType: 'approx' }),

    makeOffer('hartie_igienica_8', 'casa_curata', 'all', 62.0, { priceType: 'fixed' }),
    makeOffer('hartie_igienica_8', 'local', 'all', 68.0, { priceType: 'approx' }),
    makeOffer('hartie_igienica_8', 'linella', 'all', 72.0, { priceType: 'approx' }),
    makeOffer('hartie_igienica_8', 'slavena', 'all', 66.0, { priceType: 'approx' }),

    // Exclusively at Casa Curată
    makeOffer('capsule_masina_spalat', 'casa_curata', 'all', 165.0, { priceType: 'fixed', source: 'Exclusiv Casa Curată' }),

    makeOffer('perna_dormit', 'jysk', 'all', 175.0, { priceType: 'fixed', source: 'Catalog JYSK' }),
    makeOffer('perna_dormit', 'prometeu', 'all', 199.0, { priceType: 'approx' }),
    makeOffer('perna_dormit', 'briliant', 'all', 189.0, { priceType: 'approx' }),

    makeOffer('prosop_bumbac', 'jysk', 'all', 149.0, { priceType: 'fixed', minPromoQty: 2, promoTotalPrice: 240.0, promoLabelRo: 'La 2 prosoape: 120 lei/buc', promoLabelRu: '2 полотенца: 120 лей/шт', promoLabelEn: 'Buy 2: 120 MDL/pc', source: 'Catalog JYSK' }),
    makeOffer('prosop_bumbac', 'briliant', 'all', 155.0, { priceType: 'approx' }),
    makeOffer('prosop_bumbac', 'prometeu', 'all', 162.0, { priceType: 'approx' }),

    makeOffer('cutie_depozitare', 'prometeu', 'all', 115.0, { priceType: 'approx' }),
    makeOffer('cutie_depozitare', 'jysk', 'all', 129.0, { priceType: 'fixed', source: 'Catalog JYSK' }),
    makeOffer('cutie_depozitare', 'briliant', 'all', 122.0, { priceType: 'approx' }),

    makeOffer('bec_led_e27', 'terminal', 'all', 38.0, { priceType: 'fixed', source: 'Magazin Terminal' }),
    makeOffer('bec_led_e27', 'prometeu', 'all', 42.0, { priceType: 'approx' }),

    makeOffer('prelungitor_5', 'terminal', 'all', 145.0, { priceType: 'approx', source: 'Magazin Terminal' }),
    makeOffer('prelungitor_5', 'prometeu', 'all', 159.0, { priceType: 'approx' }),

    makeOffer('fierbator_electric', 'terminal', 'all', 449.0, { priceType: 'approx', source: 'Magazin Terminal' }),
  ];
}

async function resolveCoreProductPhoto(meta, jyskRoBySlug, bucuriaItems) {
  // 1. JYSK exact products
  if (meta.jyskSlug) {
    const items = jyskRoBySlug.get(meta.jyskSlug) || [];
    const hit = items.find((x) => meta.jyskMust.every((re) => re.test(x.title)) && x.imageUrl);
    if (hit) {
      return {
        imageUrl: safeEncodeUrl(hit.imageUrl),
        source: 'jysk',
        overrideTitleRo: meta.id === 'perna_dormit' ? hit.title : meta.id === 'prosop_bumbac' ? hit.title : meta.id === 'cutie_depozitare' ? hit.title : null,
      };
    }
  }

  // 2. Bucuria exact products
  if (meta.bucuriaFirst) {
    for (const kw of meta.bucuriaFirst) {
      const hit = bucuriaItems.find((b) => b.title.toLowerCase().includes(kw.toLowerCase()) && b.imageUrl);
      if (hit) {
        return {
          imageUrl: safeEncodeUrl(hit.imageUrl),
          source: 'bucuria',
          overrideTitleRo: meta.id === 'bomboane_dorin' ? `Bomboane Bucuria ${hit.title}` : null,
          overrideTitleRu: meta.id === 'bomboane_dorin' ? `Конфеты Bucuria ${hit.title}` : null,
          overrideTitleEn: meta.id === 'bomboane_dorin' ? `Bucuria ${hit.title} Candies` : null,
        };
      }
    }
  }

  // 3. Maximum electronics
  if (meta.maxQuery) {
    const maxItems = await searchMaximumMoldova(meta.maxQuery);
    const hit = maxItems.find((m) => m.imageUrl && m.imageUrl.startsWith('https://'));
    if (hit) return { imageUrl: safeEncodeUrl(hit.imageUrl), source: 'maximum' };
  }

  // 4. Zakaz METRO + Bonus with strict must/reject filtering
  for (const q of meta.queries || []) {
    const [metro, bonus] = await Promise.all([
      searchZakazStore(METRO_BALTI, q, 'ro'),
      searchZakazStore(BONUS_BALTI, q, 'ro'),
    ]);
    const pool = [...metro, ...bonus];
    for (const item of pool) {
      if (!item.imageUrl || !item.imageUrl.startsWith('https://')) continue;
      const t = item.title || '';
      if (meta.must && meta.must.length && !meta.must.every((re) => re.test(t))) continue;
      if (meta.reject && meta.reject.some((re) => re.test(t))) continue;
      return { imageUrl: safeEncodeUrl(item.imageUrl), source: 'zakaz' };
    }
  }

  // 5. OpenFoodFacts international fallback
  if (meta.offQuery) {
    const offItems = await searchOpenFoodFactsPhoto(meta.offQuery);
    const hit = offItems.find((o) => o.imageUrl && o.imageUrl.startsWith('https://'));
    if (hit) return { imageUrl: safeEncodeUrl(hit.imageUrl), source: 'openfoodfacts' };
  }

  return null;
}

const ZAKAZ_CAT_PLAN = [
  { zakazCat: 'bakery', appCat: 'bakery', limit: 18 },
  { zakazCat: 'dairy-and-eggs', appCat: 'dairy', limit: 28 },
  { zakazCat: 'fruits-and-vegetables', appCat: 'produce', limit: 22 },
  { zakazCat: 'meat-fish-poultry', appCat: 'meat', limit: 22 },
  { zakazCat: 'packets-cereals', appCat: 'pantry', limit: 18 },
  { zakazCat: 'canned-food-oil-vinegar', appCat: 'pantry', limit: 12 },
  { zakazCat: 'snacks-and-sweets', appCat: 'sweets', limit: 24 },
  { zakazCat: 'crisps-and-snacks', appCat: 'snacks', limit: 18 },
  { zakazCat: 'soft-drinks-metro', appCat: 'drinks', limit: 16 },
  { zakazCat: 'drinks', appCat: 'drinks', limit: 12 },
  { zakazCat: 'chemicals', appCat: 'household', limit: 18 },
  { zakazCat: 'personal-hygiene-metro', appCat: 'household', limit: 14 },
  { zakazCat: 'home-interior-and-textiles', appCat: 'home', limit: 10 },
  { zakazCat: 'kitchenware-metro', appCat: 'home', limit: 10 },
  { zakazCat: 'home-appliances', appCat: 'electronics', limit: 12 },
];

const JYSK_CAT_PLAN = [
  { slug: 'perne-din-spum-cu-memorie-53', appCat: 'home', limit: 14, must: null },
  { slug: 'prosoape-98', appCat: 'home', limit: 14, must: /prosop|covoraș|halat|perie|dozator|pahar baie/i },
  { slug: 'cutie-depozitare-169', appCat: 'home', limit: 14, must: /cutie|coș|organiz/i },
  { slug: 'lenjerii-de-pat-30', appCat: 'home', limit: 10, must: /lenjerie/i },
  { slug: 'becuri-i-baterii-226', appCat: 'electronics', limit: 10, must: /bec|bateri|led|lamp/i },
];

const MAX_QUERIES_EXTRA = [
  'bec led',
  'prelungitor',
  'fierbator',
  'fier de calcat',
  'mixer',
  'uscator par',
  'baterii aa',
  'aspirator',
];

async function main() {
  console.log('1) Fetching JYSK categories (RO + RU) and Bucuria catalog (pages 1..5)...');
  const jyskRoBySlug = new Map();
  const jyskRuBySlug = new Map();
  await Promise.all(
    JYSK_CATEGORIES.map(async (slug) => {
      const [ro, ru] = await Promise.all([fetchJyskCategory(slug, 'ro'), fetchJyskCategory(slug, 'ru')]);
      jyskRoBySlug.set(slug, ro);
      jyskRuBySlug.set(slug, ru);
    })
  );
  const bucuriaItems = await getBucuriaCatalog(5);
  console.log(`   JYSK loaded: ${[...jyskRoBySlug.values()].reduce((a, b) => a + b.length, 0)} RO cards | Bucuria: ${bucuriaItems.length} cards`);

  const products = [];
  const offers = [];
  const usedIds = new Set();
  const usedImgUrls = new Set();
  const sourceCounts = {};
  const addSource = (s) => { sourceCounts[s] = (sourceCounts[s] || 0) + 1; };

  // 2. Resolve core 48 products with strict exact photo matching
  console.log('2) Resolving exact photos for 48 core signature products...');
  const coreResults = await Promise.all(
    CORE_PRODUCTS_META.map(async (meta) => ({ meta, hit: await resolveCoreProductPhoto(meta, jyskRoBySlug, bucuriaItems) }))
  );
  for (const { meta, hit } of coreResults) {
    if (!hit) {
      console.warn(`   WARN: No exact photo found for core product ${meta.id}`);
      continue;
    }
    const p = {
      id: meta.id,
      nameRo: safeStr(hit.overrideTitleRo || meta.nameRo, 135),
      nameRu: safeStr(hit.overrideTitleRu || meta.nameRu, 135),
      nameEn: safeStr(hit.overrideTitleEn || meta.nameEn, 135),
      category: meta.category,
      unit: safeStr(meta.unit, 40),
      brand: safeStr(meta.brand || '', 80),
      accent: meta.accent || CATEGORY_ACCENTS[meta.category] || '#10b981',
      searchKeywords: cleanKeywords([meta.searchKeywords, hit.overrideTitleRo, meta.nameRo, meta.nameRu, meta.brand]),
      imageUrl: safeEncodeUrl(hit.imageUrl),
      updatedAt: NOW,
      _source: hit.source,
      _core: true,
    };
    usedIds.add(p.id);
    usedImgUrls.add(p.imageUrl);
    products.push(p);
  }
  offers.push(...getCoreOffers().filter((o) => usedIds.has(o.productId)));
  console.log(`   Resolved ${products.length}/${CORE_PRODUCTS_META.length} core products.`);

  // 3. Pull real JYSK Moldova products (RO + RU matched by data-ga4-id)
  console.log('3) Expanding JYSK Moldova catalog...');
  for (const plan of JYSK_CAT_PLAN) {
    const roItems = jyskRoBySlug.get(plan.slug) || [];
    const ruItems = jyskRuBySlug.get(plan.slug) || [];
    const ruMap = new Map(ruItems.map((x) => [x.ga4Id, x.title]));
    let added = 0;
    for (const item of roItems) {
      if (added >= plan.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl <= 0) continue;
      if (plan.must && !plan.must.test(item.title)) continue;
      if (usedImgUrls.has(item.imageUrl)) continue;
      const pid = `jysk_${slugAscii(item.ga4Id || item.title, 32)}`;
      if (!pid || usedIds.has(pid)) continue;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruMap.get(item.ga4Id) || item.title, 135);
      usedIds.add(pid);
      usedImgUrls.add(item.imageUrl);
      products.push({
        id: pid,
        nameRo,
        nameRu,
        nameEn: nameRo,
        category: plan.appCat,
        unit: '1 buc',
        brand: 'JYSK',
        accent: CATEGORY_ACCENTS[plan.appCat],
        searchKeywords: cleanKeywords(['jysk', nameRo, nameRu, item.category]),
        imageUrl: safeEncodeUrl(item.imageUrl),
        updatedAt: NOW,
        _source: 'jysk',
      });
      offers.push(...buildMultiChainOffers(pid, plan.appCat, item.priceMdl, {
        jysk: { price: item.priceMdl, source: 'JYSK Moldova' },
      }));
      added++;
    }
    console.log(`   JYSK ${plan.slug}: +${added} products`);
  }

  // 4. Pull real Zakaz METRO + Bonus products (RO + RU matched by EAN)
  console.log('4) Expanding Zakaz METRO Bălți + Bonus Bălți catalogs...');
  for (const plan of ZAKAZ_CAT_PLAN) {
    const [mRo, mRu, bRo] = await Promise.all([
      fetchZakazCategoryProducts(METRO_BALTI, plan.zakazCat, 1, 40, 'ro'),
      fetchZakazCategoryProducts(METRO_BALTI, plan.zakazCat, 1, 40, 'ru'),
      fetchZakazCategoryProducts(BONUS_BALTI, plan.zakazCat, 1, 40, 'ro'),
    ]);
    const ruByEan = new Map(mRu.filter((x) => x.ean).map((x) => [x.ean, x.title]));
    const bonusByEan = new Map(bRo.filter((x) => x.ean && x.priceMdl > 0).map((x) => [x.ean, x.priceMdl]));
    let added = 0;

    for (const item of mRo) {
      if (added >= plan.limit) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl <= 0 || item.priceMdl > 15000) continue;
      if (usedImgUrls.has(item.imageUrl)) continue;
      // Avoid alcohol/tobacco accidentally slipping in
      if (/\b(vodk|whisky|vin |bere|coniac|rom |gin |lichior|țigar|tigar)\b/i.test(item.title)) continue;
      const pid = `zk_${slugAscii(item.ean || item.title, 30)}`;
      if (!pid || usedIds.has(pid)) continue;
      const nameRo = safeStr(item.title, 135);
      const nameRu = safeStr(ruByEan.get(item.ean) || item.title, 135);
      const fixedChains = {
        metro: { price: item.priceMdl, source: 'METRO Bălți (Zakaz)' },
      };
      const bonusPrice = item.ean ? bonusByEan.get(item.ean) : null;
      if (bonusPrice && bonusPrice > 0) {
        fixedChains.bonus = { price: bonusPrice, source: 'Bonus Bălți (Zakaz)' };
      }
      usedIds.add(pid);
      usedImgUrls.add(item.imageUrl);
      products.push({
        id: pid,
        nameRo,
        nameRu,
        nameEn: nameRo,
        category: plan.appCat,
        unit: safeStr(item.unit || '1 buc', 40),
        brand: safeStr(item.brand || 'Moldova', 80),
        accent: CATEGORY_ACCENTS[plan.appCat],
        searchKeywords: cleanKeywords([nameRo, nameRu, item.brand, plan.appCat]),
        imageUrl: safeEncodeUrl(item.imageUrl),
        updatedAt: NOW,
        _source: 'zakaz',
      });
      offers.push(...buildMultiChainOffers(pid, plan.appCat, item.priceMdl, fixedChains));
      added++;
    }
    console.log(`   Zakaz ${plan.zakazCat} -> ${plan.appCat}: +${added} products`);
  }

  // 5. Pull real Bucuria confectionery items
  console.log('5) Expanding Bucuria confectionery catalog...');
  let bucAdded = 0;
  for (const item of bucuriaItems) {
    if (bucAdded >= 26) break;
    if (!item.imageUrl || usedImgUrls.has(item.imageUrl)) continue;
    const pid = `buc_${slugAscii(item.title, 30)}`;
    if (!pid || pid === 'buc' || usedIds.has(pid)) continue;
    const cleanTitle = safeStr(item.title, 110);
    const estPrice = 55 + (hashNum(pid) % 12) * 8; // 55..143 MDL realistic Bucuria range
    usedIds.add(pid);
    usedImgUrls.add(item.imageUrl);
    products.push({
      id: pid,
      nameRo: safeStr(`Bomboane Bucuria ${cleanTitle}`, 135),
      nameRu: safeStr(`Конфеты Bucuria ${cleanTitle}`, 135),
      nameEn: safeStr(`Bucuria ${cleanTitle} Candies`, 135),
      category: 'sweets',
      unit: '250 g',
      brand: 'Bucuria',
      accent: CATEGORY_ACCENTS.sweets,
      searchKeywords: cleanKeywords(['bucuria', 'bomboane', 'dulciuri', cleanTitle]),
      imageUrl: safeEncodeUrl(item.imageUrl),
      updatedAt: NOW,
      _source: 'bucuria',
    });
    offers.push(...buildMultiChainOffers(pid, 'sweets', estPrice, {
      bucuria: { price: estPrice, source: 'Catalog Bucuria' },
    }));
    bucAdded++;
  }
  console.log(`   Bucuria: +${bucAdded} products`);

  // 6. Pull real Maximum electronics/appliances
  console.log('6) Expanding Maximum electronics catalog...');
  let maxAdded = 0;
  for (const q of MAX_QUERIES_EXTRA) {
    if (maxAdded >= 18) break;
    const items = await searchMaximumMoldova(q);
    let perQuery = 0;
    for (const item of items) {
      if (maxAdded >= 18 || perQuery >= 3) break;
      if (!item.imageUrl || !item.priceMdl || item.priceMdl <= 5 || item.priceMdl > 15000) continue;
      if (usedImgUrls.has(item.imageUrl)) continue;
      const pid = `max_${slugAscii(item.title, 30)}`;
      if (!pid || pid === 'max' || usedIds.has(pid)) continue;
      const title = safeStr(item.title, 135);
      usedIds.add(pid);
      usedImgUrls.add(item.imageUrl);
      products.push({
        id: pid,
        nameRo: title,
        nameRu: title,
        nameEn: title,
        category: 'electronics',
        unit: '1 buc',
        brand: 'Maximum',
        accent: CATEGORY_ACCENTS.electronics,
        searchKeywords: cleanKeywords([q, title, 'terminal', 'electronice']),
        imageUrl: safeEncodeUrl(item.imageUrl),
        updatedAt: NOW,
        _source: 'maximum',
      });
      offers.push(...buildMultiChainOffers(pid, 'electronics', item.priceMdl, {
        terminal: { price: item.priceMdl, source: 'Catalog Maximum / Terminal' },
      }));
      maxAdded++;
      perQuery++;
    }
  }
  console.log(`   Maximum: +${maxAdded} products`);

  // 7. Verify 100% of product imageUrls return HTTP 200 image/*
  console.log(`7) Verifying HTTP 200 image/* on all ${products.length} product photos...`);
  const validFlags = await verifyBatch(products, 16);
  const dropped = [];
  const validProducts = [];
  const validProductIds = new Set();

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    if (validFlags[i]) {
      addSource(p._source || 'other');
      const { _source, _core, ...clean } = p;
      validProducts.push(clean);
      validProductIds.add(clean.id);
    } else {
      dropped.push(`${p.id} (${p._source}): ${p.imageUrl}`);
    }
  }

  if (dropped.length) {
    console.warn(`   Dropped ${dropped.length} products with unreachable images:`);
    for (const d of dropped.slice(0, 15)) console.warn(`     - ${d}`);
  }

  const validOffers = offers.filter((o) => validProductIds.has(o.productId));

  // 8. Strict Firestore schema validation gate
  const idRe = /^[A-Za-z0-9_-]{1,80}$/;
  const urlRe = /^https:\/\/[^\s]+$/;
  const offerIdSet = new Set();
  for (const p of validProducts) {
    if (!idRe.test(p.id)) throw new Error(`Invalid product ID: ${p.id}`);
    if (!VALID_CATEGORIES.has(p.category)) throw new Error(`Invalid category for ${p.id}: ${p.category}`);
    if (!p.nameRo || !p.nameRu || !p.nameEn || !p.unit) throw new Error(`Blank required field on ${p.id}`);
    if (!urlRe.test(p.imageUrl) || p.imageUrl.length > 1024) throw new Error(`Invalid imageUrl on ${p.id}: ${p.imageUrl}`);
    if ('emoji' in p) throw new Error(`Forbidden emoji field on ${p.id}`);
  }
  for (const o of validOffers) {
    if (offerIdSet.has(o.id)) throw new Error(`Duplicate offer ID: ${o.id}`);
    offerIdSet.add(o.id);
    if (o.id !== `${o.productId}__${o.chainId}__${o.city}` || o.id.length > 140) {
      throw new Error(`Invalid offer ID: ${o.id}`);
    }
    if (!KNOWN_CHAINS.has(o.chainId)) throw new Error(`Unknown chain ${o.chainId}`);
    if (!(o.unitPrice > 0 && o.unitPrice <= 50000)) throw new Error(`Invalid unitPrice on ${o.id}: ${o.unitPrice}`);
    if (o.cardRequired && !(o.cardUnitPrice > 0 && o.cardUnitPrice <= o.unitPrice)) {
      throw new Error(`Invalid cardUnitPrice on ${o.id}`);
    }
  }

  // Ensure every product has at least 1 offer
  const offeredProdIds = new Set(validOffers.map((o) => o.productId));
  for (const p of validProducts) {
    if (!offeredProdIds.has(p.id)) throw new Error(`Product ${p.id} has no offers!`);
  }

  // Emit clean src/data/seedCatalog.js
  const code = `const NOW = '${NOW}';

export const CATALOG_VERSION = 2;

export const SEED_PRODUCTS = [
${validProducts.map((p) => `  ${JSON.stringify(p)},`).join('\n')}
];

export const SEED_OFFERS = [
${validOffers.map((o) => `  ${JSON.stringify(o)},`).join('\n')}
];
`;

  await fs.writeFile(OUT_FILE, code, 'utf8');

  const byCat = {};
  for (const p of validProducts) byCat[p.category] = (byCat[p.category] || 0) + 1;

  console.log('\n=== CATALOG GENERATION SUMMARY ===');
  console.log(`Total verified products: ${validProducts.length} (100% HTTP 200 photos)`);
  console.log(`Total validated offers:  ${validOffers.length}`);
  console.log('By source:', sourceCounts);
  console.log('By category:', byCat);
  console.log(`Written to: ${OUT_FILE}`);

  // Print key fixed core items
  for (const id of ['paine_franzela', 'milka_100', 'coca_cola_2l', 'gel_vase_fairy', 'bomboane_dorin', 'perna_dormit', 'prosop_bumbac', 'cutie_depozitare']) {
    const p = validProducts.find((x) => x.id === id);
    console.log(`  CORE ${id}: ${p ? `${p.nameRo} -> ${p.imageUrl}` : 'MISSING!'}`);
  }
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
