import { readFileSync, writeFileSync } from 'node:fs';
import {
  searchZakazStore,
  searchMooldoDeals,
  searchBucuriaCatalog,
  searchJyskMoldova,
  searchMaximumMoldova,
  ZAKAZ_STORES,
} from '../src/server/moldovaRetailApi.js';
import { SEED_PRODUCTS } from '../src/data/seedCatalog.js';
import { STORE_CHAINS } from '../src/data/chains.js';

const METRO_BALTI = ZAKAZ_STORES.balti[0].id;
const BONUS_BALTI = ZAKAZ_STORES.balti[1].id;
const METRO_CHISINAU = ZAKAZ_STORES.chisinau[0].id;

// Specific verified queries + required title keywords to prevent wrong matches (e.g. toaster for bread)
const PRODUCT_SPECS = {
  paine_franzela: { src: 'zakaz', queries: ['Franzeluta paine feliata', 'Paine alba feliata'], must: ['paine', 'franzela', 'baton', 'bread'], deny: ['prajitor', 'sandwich', 'pesmet'] },
  covrigi_mac: { src: 'zakaz', queries: ['covrigi mac', 'sushki', 'covrigi'], must: ['covrig', 'sushk', 'colac'], deny: ['biscuit'] },
  lavash_armenesc: { src: 'zakaz', queries: ['lavas armenesc', 'lavas'], must: ['lavas'], deny: ['sos', 'kebab'] },
  lapte_jlc_25: { src: 'zakaz', queries: ['Lapte JLC 2.5%', 'Lapte JLC'], must: ['lapte', 'jlc'], deny: ['condensat', 'ciocolat', 'praf'] },
  smantana_alba_20: { src: 'zakaz', queries: ['Smantana Alba 20%', 'Smantana 20%'], must: ['smantana'], deny: ['chips', 'sos', 'pringles', 'lays', 'crème'] },
  unt_president_82: { src: 'zakaz', queries: ['Unt President 82%', 'Unt 82% 200g', 'Unt President'], must: ['unt'], deny: ['ara', 'ulei', 'margarina', 'rulou'] },
  oua_gaina_10: { src: 'zakaz', queries: ['Oua gaina 10', 'Oua 10 buc', 'oua'], must: ['oua', 'ou '], deny: ['kinder', 'ciocolat', 'vopsea', 'paste', 'maionez', 'gel', 'wellneo'] },
  branza_vaci_5: { src: 'zakaz', queries: ['Branza de vaci 5%', 'Branza vaci'], must: ['branza'], deny: ['placinta', 'coltunasi', 'crema'] },
  iaurt_grecesc: { src: 'zakaz', queries: ['Iaurt grecesc 2%', 'Iaurt grecesc'], must: ['iaurt', 'yogurt'], deny: ['prajit', 'bautura'] },
  mere_golden: { src: 'zakaz', queries: ['Mere Golden', 'mere'], must: ['mere', 'golden'], deny: ['suc', 'otet', 'compot', 'piure', 'cidru'] },
  banane_ecuador: { src: 'zakaz', queries: ['banane kg', 'banane'], must: ['banan'], deny: ['suc', 'iaurt', 'chips', 'nectar', 'milk'] },
  cartofi_albi: { src: 'zakaz', queries: ['cartofi kg', 'cartofi albi', 'cartofi'], must: ['cartof'], deny: ['coltunasi', 'chips', 'piure', 'congelat', 'fri', 'pai'] },
  rosii_sera: { src: 'zakaz', queries: ['rosii kg', 'rosii'], must: ['rosi', 'tomat'], deny: ['sos', 'pasta', 'ketchup', 'suc', 'conserv', 'uscat'] },
  ceapa_galbena: { src: 'zakaz', queries: ['ceapa galbena', 'ceapa kg', 'ceapa'], must: ['ceap'], deny: ['chips', 'sos', 'pringles', 'condiment'] },
  fileu_pui: { src: 'zakaz', queries: ['fileu pui', 'piept de pui'], must: ['pui', 'fileu', 'piept'], deny: ['supa', 'bulion', 'caine', 'pisic', 'conserv', 'hrana', 'salata', 'crenvur'] },
  salam_doctor: { src: 'zakaz', queries: ['salam doctorsk', 'parizer rogob', 'salam fiert'], must: ['salam', 'parizer', 'kolbas', 'doctor'], deny: ['sandwich', 'pizza'] },
  crenvursti_pui: { src: 'zakaz', queries: ['crenvursti pui', 'crenvursti'], must: ['crenvur', 'sosisk'], deny: ['pizza', 'placinta'] },
  ulei_floarea: { src: 'zakaz', queries: ['Ulei Floris 1l', 'Ulei floarea soarelui 1l'], must: ['ulei'], deny: ['masline', 'cosmet', 'corp', 'par', 'sardine', 'ton'] },
  zahar_alb: { src: 'zakaz', queries: ['Zahar cristal 1kg', 'Zahar alb 1kg', 'zahar 1kg'], must: ['zahar'], deny: ['condensat', 'vanilat', 'fara zahar', 'bautura', 'guma'] },
  faina_grau: { src: 'zakaz', queries: ['Faina de grau 2kg', 'Faina grau'], must: ['faina'], deny: ['malai', 'ovaz', 'migdale'] },
  orez_rotund: { src: 'zakaz', queries: ['Orez rotund', 'orez'], must: ['orez'], deny: ['lapte', 'bautura', 'otet', 'sos', 'ciocolat', 'crack', 'expan'] },
  paste_spaghetti: { src: 'zakaz', queries: ['Barilla Spaghetti', 'spaghetti 500g'], must: ['spaghetti', 'paste'], deny: ['sos', 'tomat'] },
  hrisca_mold: { src: 'zakaz', queries: ['Hrisca 800g', 'hrisca'], must: ['hrisc'], deny: ['paine', 'faina'] },
  milka_100: { src: 'zakaz', queries: ['Milka 100g', 'Ciocolata Milka'], must: ['milka'], deny: ['biscuit', 'prajit', 'crema', 'iaurt'] },
  bomboane_chisinau_seara: { src: 'bucuria', queries: ['chisinau', 'seara', 'vesper'], must: ['chișinău', 'chisinau', 'seară', 'seara'] },
  bomboane_meteorit: { src: 'bucuria', queries: ['meteorit'], must: ['meteorit'] },
  bomboane_dorin: { src: 'bucuria', queries: ['dorinta', 'dorința', 'bucuria', 'asorti'], must: ['dorin', 'bucuria', 'asort', 'livada', 'folclor'] },
  napolitane_crema: { src: 'zakaz', queries: ['Roshen napolitane', 'napolitane cacao'], must: ['napolitan', 'vafel', 'wafel'], deny: ['inghetata'] },
  chips_mic: { src: 'zakaz', queries: ['Chips Lays sare', 'Lays sare'], must: ['lay', 'chips'], deny: ['sos', 'dip', 'hot wheels', 'paprika'] },
  chips_mare: { src: 'zakaz', queries: ['Chips Lays Paprika 125g', 'Lays paprika'], must: ['lay', 'chips'], deny: ['sos', 'hot wheels'] },
  seminte_prajite: { src: 'zakaz', queries: ['seminte prajite sare', 'seminte floarea'], must: ['semint'], deny: ['paine', 'ulei', 'chia', 'dovleac'] },
  biscuiti_sarati: { src: 'zakaz', queries: ['Tuc cracker', 'biscuiti sarati cracker'], must: ['tuc', 'cracker', 'biscuit'], deny: ['ciocolat', 'crema'] },
  apa_om_15: { src: 'zakaz', queries: ['Apa OM plata 1.5', 'Apa OM 1.5l'], must: ['apa', 'om'], deny: ['gazata', 'micelara', 'perfum'] },
  suc_natural_mere: { src: 'zakaz', queries: ['Naturalis suc mere 1l', 'suc mere 1l'], must: ['suc', 'mere'], deny: ['bautura', 'nektar'] },
  cafea_jacobs_250: { src: 'zakaz', queries: ['Jacobs Kronung 250g', 'Jacobs macinata 250g'], must: ['jacobs', 'cafea'], deny: ['capsule', 'solubil', '3in1'] },
  ceai_verde_25: { src: 'zakaz', queries: ['Greenfield green tea', 'ceai verde 25'], must: ['ceai', 'tea', 'greenfield'], deny: ['fruct', 'bautura'] },
  coca_cola_2l: { src: 'zakaz', queries: ['Coca-Cola 2l', 'Coca Cola 2l'], must: ['coca', 'cola'], deny: ['zero', 'doza', '0.33', '0.5'] },
  detergent_ariel_3kg: { src: 'zakaz', queries: ['Ariel Color', 'Detergent Ariel'], must: ['ariel'], deny: ['pods', 'capsul', 'gel'] },
  gel_vase_fairy: { src: 'mooldo_zakaz', queries: ['Fairy lamaie', 'Fairy detergent vase'], must: ['fairy'], deny: ['capsul', 'tablete', 'masina'] },
  balsam_lenor: { src: 'zakaz', queries: ['Lenor balsam rufe', 'Lenor'], must: ['lenor'], deny: ['perle'] },
  hartie_igienica_8: { src: 'zakaz', queries: ['Zewa hartie igienica 8', 'Zewa hartie igienica'], must: ['zewa', 'hartie'], deny: ['servet', 'prosop', 'batist'] },
  capsule_masina_spalat: { src: 'zakaz', queries: ['Persil capsule', 'Persil Discs'], must: ['persil'], deny: ['gel', 'pudra', 'pulbere'] },
  perna_dormit: { src: 'jysk', queries: ['perna 50x70', 'perna'], must: ['pern'], deny: ['fata', 'față', 'cutie', 'husa', 'husă', 'sezut', 'șezut', 'gradina'] },
  prosop_bumbac: { src: 'jysk', queries: ['prosop 70x140', 'prosop bumbac', 'prosop'], must: ['prosop'], deny: ['suport', 'cuiere', 'carlig'] },
  cutie_depozitare: { src: 'jysk', queries: ['cutie depozitare', 'probox'], must: ['cutie', 'depozitare', 'probox'], deny: ['perne beder', 'lemn'] },
  bec_led_e27: { src: 'maximum', queries: ['bec led E27', 'bec Philips LED E27'], must: ['led', 'bec', 'lamp'], deny: ['lampa de masa', 'aplica', 'lustra', 'banda', 'proiector'] },
  prelungitor_5: { src: 'maximum', queries: ['prelungitor 5 prize', 'prelungitor'], must: ['prelungit'], deny: ['cablu'] },
  fierbator_electric: { src: 'maximum', queries: ['fierbator electric 1.7', 'fierbator Gorenje'], must: ['fierb', 'ceainic', 'kettl'], deny: ['apa', 'filtru'] },
};

function matchesRules(title, spec) {
  const t = String(title || '').toLowerCase();
  if (spec.deny && spec.deny.some((d) => t.includes(d.toLowerCase()))) return false;
  if (spec.must && !spec.must.some((m) => t.includes(m.toLowerCase()))) return false;
  return true;
}

async function verifyImageUrl(url) {
  if (!url || !url.startsWith('https://')) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Referer: 'https://cossmart-md-430021709180.europe-west2.run.app/',
      },
    });
    const ct = resp.headers.get('content-type') || '';
    const ok = resp.ok && ct.startsWith('image/');
    try { await resp.body?.cancel(); } catch {}
    return ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function findImageForProduct(product) {
  const spec = PRODUCT_SPECS[product.id];
  if (!spec) return null;

  const candidates = [];

  if (spec.src === 'bucuria') {
    for (const q of spec.queries) {
      const items = await searchBucuriaCatalog(q);
      for (const it of items) {
        if (matchesRules(it.title, spec)) candidates.push(it);
      }
    }
    // Fallback to Zakaz Bucuria search
    if (candidates.length === 0) {
      const z = await searchZakazStore(METRO_BALTI, `bucuria ${spec.queries[0]}`);
      candidates.push(...z.filter((it) => matchesRules(it.title, spec)));
    }
    // Fallback to any Bucuria candy on bucuria.md/catalog
    if (candidates.length === 0) {
      const all = await searchBucuriaCatalog('');
      candidates.push(...all.slice(0, 5));
    }
  } else if (spec.src === 'jysk') {
    for (const q of spec.queries) {
      const items = await searchJyskMoldova(q);
      for (const it of items) {
        if (matchesRules(it.title, spec)) candidates.push(it);
      }
    }
  } else if (spec.src === 'maximum') {
    for (const q of spec.queries) {
      const items = await searchMaximumMoldova(q);
      for (const it of items) {
        if (matchesRules(it.title, spec)) candidates.push(it);
      }
    }
    if (candidates.length === 0) {
      for (const q of spec.queries) {
        const m = await searchMooldoDeals(q);
        candidates.push(...m.products.filter((it) => matchesRules(it.title, spec)));
      }
    }
  } else {
    // zakaz or mooldo_zakaz
    for (const q of spec.queries) {
      const [zMetro, zBonus, zChi] = await Promise.all([
        searchZakazStore(METRO_BALTI, q),
        searchZakazStore(BONUS_BALTI, q),
        searchZakazStore(METRO_CHISINAU, q),
      ]);
      for (const it of [...zMetro, ...zBonus, ...zChi]) {
        if (matchesRules(it.title, spec)) candidates.push(it);
      }
      if (candidates.length > 0 && spec.src === 'zakaz') break;
    }
    if (candidates.length === 0 || spec.src === 'mooldo_zakaz') {
      for (const q of spec.queries) {
        const m = await searchMooldoDeals(q);
        for (const it of m.products) {
          if (matchesRules(it.title, spec)) candidates.push(it);
        }
      }
    }
    // Relaxed fallback without deny
    if (candidates.length === 0) {
      const m = await searchMooldoDeals(spec.queries[0]);
      if (m.products.length > 0) candidates.push(m.products[0]);
    }
  }

  const seen = new Set();
  for (const c of candidates) {
    if (!c?.imageUrl || seen.has(c.imageUrl)) continue;
    seen.add(c.imageUrl);
    if (await verifyImageUrl(c.imageUrl)) {
      return { imageUrl: c.imageUrl, source: c.source, matchedTitle: c.title };
    }
  }
  return null;
}

async function fetchChainLogos() {
  const logos = {};
  const queries = [
    'linella', 'local', 'slavena', 'kaufland', 'metro', 'bonus',
    'fourchette', 'casa curata', 'cip', 'nr1', 'fidesco', 'jysk',
  ];
  for (const q of queries) {
    const res = await searchMooldoDeals(q);
    for (const s of res.shops) {
      if (s.chainId && s.logoUrl && !logos[s.chainId]) {
        if (await verifyImageUrl(s.logoUrl)) {
          logos[s.chainId] = s.logoUrl;
        }
      }
    }
  }
  // Official favicons / logos for chains not on Mooldo
  const extras = {
    bucuria: 'https://bucuria.md/images/favicons/favicon-96x96.png',
    jysk: 'https://jysk.md/favicon.ico',
  };
  for (const [cid, url] of Object.entries(extras)) {
    if (!logos[cid] && (await verifyImageUrl(url))) {
      logos[cid] = url;
    }
  }
  return logos;
}

async function main() {
  console.log('1) Fetching official store chain logos...');
  const logos = await fetchChainLogos();
  console.log('Logos verified:', Object.keys(logos).length, Object.keys(logos));

  // Inject logoUrl into chains.js
  let chainsSrc = readFileSync('src/data/chains.js', 'utf8');
  for (const chain of STORE_CHAINS) {
    const url = logos[chain.id] || '';
    const blockRe = new RegExp(`(id:\\s*'${chain.id}'[\\s\\S]*?)(logoUrl:\\s*'[^']*',\\s*)?(is24hDefault:\\s*(?:true|false),)`);
    if (blockRe.test(chainsSrc)) {
      chainsSrc = chainsSrc.replace(blockRe, `$1logoUrl: '${url}',\n    $3`);
    }
  }
  writeFileSync('src/data/chains.js', chainsSrc);

  console.log('2) Fetching original product photos for all 48 products...');
  const results = {};
  let okCount = 0;
  const missing = [];

  for (const p of SEED_PRODUCTS) {
    const hit = await findImageForProduct(p);
    if (hit) {
      results[p.id] = hit;
      okCount++;
      console.log(`  OK  ${p.id.padEnd(24)} [${hit.source.padEnd(7)}] ${hit.matchedTitle.slice(0, 40)} -> ${hit.imageUrl.slice(0, 65)}`);
    } else {
      missing.push(p.id);
      console.log(`  MISS ${p.id}`);
    }
  }

  console.log(`\nSummary: ${okCount}/${SEED_PRODUCTS.length} products verified HTTP 200 image/*`);
  if (missing.length > 0) {
    console.log('Missing:', missing);
  }

  // Inject imageUrl into seedCatalog.js
  let seedSrc = readFileSync('src/data/seedCatalog.js', 'utf8');
  for (const p of SEED_PRODUCTS) {
    const url = results[p.id]?.imageUrl || '';
    const escapedUrl = url.replace(/'/g, "\\'");
    const lineRe = new RegExp(`(\\{\\s*id:\\s*'${p.id}',[^\\n]*?)(\\s*,\\s*imageUrl:\\s*'[^']*')?(\\s*,\\s*updatedAt:\\s*NOW\\s*\\})`);
    if (lineRe.test(seedSrc)) {
      seedSrc = seedSrc.replace(lineRe, `$1, imageUrl: '${escapedUrl}'$3`);
    }
  }
  writeFileSync('src/data/seedCatalog.js', seedSrc);
  console.log('Updated src/data/chains.js and src/data/seedCatalog.js');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
