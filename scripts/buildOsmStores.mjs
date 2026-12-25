import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORE_CHAINS } from '../src/data/chains.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'osmStores.js');
const UA = 'CosSmartMD/1.0 (https://github.com/preferenc3/shopping)';

const CITIES = {
  balti: {
    name: 'Bălți',
    searchName: 'Balti',
    center: { lat: 47.7617, lng: 27.9289 },
    viewbox: '27.85,47.82,28.00,47.71', // left,top,right,bottom
    maxRadiusMeters: 12000,
  },
  chisinau: {
    name: 'Chișinău',
    searchName: 'Chisinau',
    center: { lat: 47.0105, lng: 28.8638 },
    viewbox: '28.74,47.09,28.97,46.93',
    maxRadiusMeters: 16000,
  },
};

const CHAIN_ALIASES = {
  linella: ['Linella'],
  local: ['Local', 'Local Discounter'],
  slavena: ['Slavena'],
  kaufland: ['Kaufland'],
  metro: ['Metro'],
  bonus: ['Bonus'],
  fourchette: ['Fourchette', 'Furshet'],
  casa_curata: ['Casa Curata', 'Casa Curată'],
  bucuria: ['Bucuria'],
  victoria: ['Victoria', 'Victoria Market'],
  primul: ['Primul'],
  cip: ['Cip Market', 'Cip'],
  prometeu: ['Prometeu'],
  jysk: ['JYSK'],
  terminal: ['Terminal'],
  briliant: ['Briliant'],
  nr1: ['Nr1', 'Nr 1'],
  fidesco: ['Fidesco'],
  velmart: ['Velmart'],
};

const CHAIN_MATCH_RE = {
  linella: /linella/i,
  local: /\blocal\b/i,
  slavena: /slavena/i,
  kaufland: /kaufland/i,
  metro: /\bmetro\b/i,
  bonus: /\bbonus\b/i,
  fourchette: /fourchette|furshet|furset|фуршет/i,
  casa_curata: /casa\s*curat|casă\s*curat/i,
  bucuria: /bucuria/i,
  victoria: /victoria/i,
  primul: /primul/i,
  cip: /\bcip\b/i,
  prometeu: /prometeu/i,
  jysk: /\bjysk\b/i,
  terminal: /terminal/i,
  briliant: /briliant/i,
  nr1: /nr\.?\s*1|№\s*1|num[aă]rul\s*1/i,
  fidesco: /fidesco/i,
  velmart: /velmart/i,
};

const ALLOWED_CLASSES = new Set([
  'shop',
  'amenity',
  'building',
  'retail',
  'commercial',
  'office',
  'landuse',
]);

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function dailyPeriods(openHour, openMin, closeHour, closeMin) {
  return Array.from({ length: 7 }, (_, day) => ({
    open: { day, hour: openHour, minute: openMin },
    close: { day, hour: closeHour, minute: closeMin },
  }));
}

function fmtTime(h, m) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function buildHoursForChain(chainId, osmOpeningHours) {
  const raw = String(osmOpeningHours || '').trim();
  if (/^24\/7$/i.test(raw)) {
    return {
      periods: [{ open: { day: 0, hour: 0, minute: 0 } }],
      weekdayDescriptions: ['Deschis 24/24'],
    };
  }
  const simple = raw.match(/^(?:Mo-Su\s+)?(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/i);
  if (simple) {
    const oh = Number(simple[1]);
    const om = Number(simple[2]);
    const ch = Number(simple[3]);
    const cm = Number(simple[4]);
    if (oh <= 23 && ch <= 24 && om <= 59 && cm <= 59 && (ch > oh || (ch === oh && cm > om))) {
      const closeH = ch === 24 ? 23 : ch;
      const closeM = ch === 24 ? 59 : cm;
      return {
        periods: dailyPeriods(oh, om, closeH, closeM),
        weekdayDescriptions: [`Zilnic: ${fmtTime(oh, om)}–${fmtTime(ch, cm)}`],
      };
    }
  }

  if (chainId === 'victoria') {
    return {
      periods: [{ open: { day: 0, hour: 0, minute: 0 } }],
      weekdayDescriptions: ['Deschis 24/24'],
    };
  }
  if (chainId === 'kaufland') {
    return {
      periods: dailyPeriods(7, 30, 22, 0),
      weekdayDescriptions: ['Zilnic: 07:30–22:00'],
    };
  }
  if (chainId === 'metro') {
    return {
      periods: dailyPeriods(6, 0, 22, 0),
      weekdayDescriptions: ['Zilnic: 06:00–22:00'],
    };
  }
  if (chainId === 'primul') {
    return {
      periods: dailyPeriods(8, 0, 20, 0),
      weekdayDescriptions: ['Zilnic: 08:00–20:00'],
    };
  }
  if (['casa_curata', 'bucuria', 'jysk', 'prometeu', 'terminal', 'briliant'].includes(chainId)) {
    return {
      periods: dailyPeriods(9, 0, 20, 0),
      weekdayDescriptions: ['Zilnic: 09:00–20:00'],
    };
  }
  return {
    periods: dailyPeriods(8, 0, 22, 0),
    weekdayDescriptions: ['Zilnic: 08:00–22:00'],
  };
}

// Public street addresses verified from official store locators / local directories (geocoded via OpenStreetMap Nominatim).
const VERIFIED_PUBLIC_ADDRESSES = {
  balti: {
    casa_curata: [
      'Strada Independenței 39, Bălți',
      'Strada Bulgară 57, Bălți',
      'Strada Concilierii Naționale 1, Bălți',
    ],
    victoria: [
      'Strada Ștefan cel Mare și Sfânt 91, Bălți',
      'Calea Ieșilor, Bălți',
    ],
    primul: ['Strada Feroviarilor 79, Bălți'],
    cip: ['Strada Locomotivelor, Bălți', 'Strada Mihai Viteazul, Bălți'],
    prometeu: ['Strada Independenței 30, Bălți'],
    briliant: ['Strada Nicolae Testemițanu, Bălți'],
    slavena: ['Strada Decebal 124, Bălți'],
  },
  chisinau: {
    slavena: ['Strada Valea Bâcului 1/1, Chișinău'],
  },
};

function formatAddress(item, fallbackCity) {
  const a = item.address || {};
  const parts = [];
  if (a.road) {
    parts.push(a.house_number ? `${a.road} ${a.house_number}` : a.road);
  }
  const area = a.suburb || a.city_district || a.neighbourhood || '';
  if (area && !parts.join(' ').includes(area)) parts.push(area);
  parts.push(a.city || a.town || fallbackCity);
  const formatted = parts.filter(Boolean).join(', ').trim();
  if (formatted.length >= 4) return formatted;
  return String(item.display_name || fallbackCity)
    .split(',')
    .slice(0, 3)
    .join(',')
    .trim();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function queryNominatim(query, cityInfo) {
  const u = new URL('https://nominatim.openstreetmap.org/search');
  u.searchParams.set('q', query);
  u.searchParams.set('format', 'json');
  u.searchParams.set('addressdetails', '1');
  u.searchParams.set('extratags', '1');
  u.searchParams.set('countrycodes', 'md');
  u.searchParams.set('bounded', '1');
  u.searchParams.set('viewbox', cityInfo.viewbox);
  u.searchParams.set('limit', '12');

  const resp = await fetch(u.toString(), {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!resp.ok) {
    throw new Error(`Nominatim HTTP ${resp.status} for "${query}"`);
  }
  return await resp.json();
}

function pickSpreadBranches(candidates, maxCount = 6) {
  if (candidates.length <= maxCount) return candidates;
  const chosen = [candidates[0]];
  const remaining = candidates.slice(1);
  while (chosen.length < maxCount && remaining.length > 0) {
    let bestIdx = 0;
    let bestMinDist = -1;
    for (let i = 0; i < remaining.length; i++) {
      const c = remaining[i];
      let minDist = Infinity;
      for (const ch of chosen) {
        const d = haversineMeters(c.position.lat, c.position.lng, ch.position.lat, ch.position.lng);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestIdx = i;
      }
    }
    chosen.push(remaining.splice(bestIdx, 1)[0]);
  }
  return chosen;
}

async function main() {
  const out = { balti: [], chisinau: [] };

  for (const [cityId, cityInfo] of Object.entries(CITIES)) {
    console.log(`\n=== ${cityInfo.name} (${cityId}) ===`);
    const chains = STORE_CHAINS.filter((c) => c.cities.includes(cityId));

    for (const chain of chains) {
      const aliases = CHAIN_ALIASES[chain.id] || [chain.name];
      const matchRe = CHAIN_MATCH_RE[chain.id];
      const accepted = [];

      for (const alias of aliases) {
        const q = `${alias} ${cityInfo.searchName} Moldova`;
        let hits = [];
        try {
          hits = await queryNominatim(q, cityInfo);
        } catch (err) {
          console.warn(`  WARN ${chain.id} "${q}": ${err.message}`);
          await sleep(1500);
          continue;
        }
        await sleep(1100);

        for (const h of hits) {
          const lat = Number(h.lat);
          const lng = Number(h.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const dist = haversineMeters(cityInfo.center.lat, cityInfo.center.lng, lat, lng);
          if (dist > cityInfo.maxRadiusMeters) continue;

          const cls = String(h.class || '').toLowerCase();
          const nameRaw = String(h.name || h.display_name?.split(',')[0] || '').trim();
          const isAllowedClass = ALLOWED_CLASSES.has(cls);
          // Skip streets/highways/bus stops/etc. unless explicitly a shop or matching brand
          if (!isAllowedClass) continue;
          if (cls === 'landuse' && !matchRe.test(nameRaw)) continue;
          if (h.type === 'residential' || h.type === 'apartments' || h.type === 'hotel') continue;
          if (chain.id === 'local' && /consiliu|primăr|birou|office|policlinic|hotel|farmac/i.test(h.display_name || '')) continue;
          if (chain.id === 'metro' && /stați|station|strada|street|calea|hotel/i.test(nameRaw)) continue;
          if (chain.id === 'victoria' && /banc|bank|farmac|hotel|strada|restaurant|cafe|salon|farmacie|apart/i.test(h.display_name || '')) continue;
          if (chain.id === 'terminal' && /autobuz|bus|gara|auto|troleib|stați|gas|petrol|airport/i.test(h.display_name || '')) continue;
          if (chain.id === 'briliant' && /strada|hotel|restaurant|salon/i.test(h.display_name || '')) continue;
          if (chain.id === 'prometeu' && /liceu|școal|school|strada|hotel|stadion/i.test(h.display_name || '')) continue;
          if (chain.id === 'bonus' && /farmac|hotel|salon/i.test(h.display_name || '')) continue;
          if (matchRe && !matchRe.test(`${nameRaw} ${h.extratags?.brand || ''}`)) continue;

          // Deduplicate within 120m for same chain
          if (accepted.some((ex) => haversineMeters(ex.position.lat, ex.position.lng, lat, lng) < 120)) {
            continue;
          }

          // Prefer shop nodes over buildings
          const priority = cls === 'shop' ? 0 : cls === 'retail' ? 1 : cls === 'amenity' ? 2 : 3;
          const hours = buildHoursForChain(chain.id, h.extratags?.opening_hours);
          const cleanName = nameRaw && matchRe.test(nameRaw) ? nameRaw : chain.name;

          accepted.push({
            id: `osm_${chain.id}_${cityId}_${h.osm_type?.[0] || 'n'}${h.osm_id}`,
            chainId: chain.id,
            chainName: chain.name,
            name: cleanName,
            address: formatAddress(h, cityInfo.name),
            position: { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 },
            weekdayDescriptions: hours.weekdayDescriptions,
            periods: hours.periods,
            city: cityId,
            _priority: priority,
            _dist: dist,
          });
        }

        if (accepted.length > 0) break;
      }

      // Supplement with verified public addresses (geocoded via Nominatim)
      const verifiedList = VERIFIED_PUBLIC_ADDRESSES[cityId]?.[chain.id] || [];
      for (const addr of verifiedList) {
        const queries = [addr];
        const streetOnly = addr.replace(/\s+\d+[A-Za-z/-]*\s*,/, ',');
        if (streetOnly !== addr) queries.push(streetOnly);
        for (const qAddr of queries) {
          let hits = [];
          try {
            hits = await queryNominatim(`${qAddr}, Moldova`, cityInfo);
          } catch (err) {
            console.warn(`  WARN geocode ${chain.id} "${qAddr}": ${err.message}`);
            await sleep(1400);
            continue;
          }
          await sleep(1100);
          const h = hits.find((item) => {
            const lat = Number(item.lat);
            const lng = Number(item.lon);
            return (
              Number.isFinite(lat) &&
              Number.isFinite(lng) &&
              haversineMeters(cityInfo.center.lat, cityInfo.center.lng, lat, lng) <= cityInfo.maxRadiusMeters
            );
          });
          if (!h) continue;
          const lat = Number(h.lat);
          const lng = Number(h.lon);
          if (accepted.some((ex) => haversineMeters(ex.position.lat, ex.position.lng, lat, lng) < 120)) {
            break;
          }
          const hours = buildHoursForChain(chain.id, h.extratags?.opening_hours);
          accepted.push({
            id: `osm_${chain.id}_${cityId}_addr_${String(h.osm_id || Math.round(lat * 1e5))}`,
            chainId: chain.id,
            chainName: chain.name,
            name: chain.name,
            address: addr,
            position: { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 },
            weekdayDescriptions: hours.weekdayDescriptions,
            periods: hours.periods,
            city: cityId,
            _priority: 1,
            _dist: haversineMeters(cityInfo.center.lat, cityInfo.center.lng, lat, lng),
          });
          break;
        }
      }

      accepted.sort((a, b) => a._priority - b._priority || a._dist - b._dist);
      const picked = pickSpreadBranches(accepted, 6).map(({ _priority, _dist, ...clean }) => clean);
      out[cityId].push(...picked);
      console.log(`  ${chain.id.padEnd(13)} -> ${picked.length} branch(es)${picked[0] ? ` | ${picked[0].address}` : ''}`);
    }
  }

  const cityCenters = {
    balti: CITIES.balti.center,
    chisinau: CITIES.chisinau.center,
  };

  const code = `// Auto-generated verified OpenStreetMap store directory for Bălți & Chișinău.
// Source: © OpenStreetMap contributors (ODbL) via Nominatim.
// Generated at: ${new Date().toISOString()}

export const OSM_ATTRIBUTION = '© OpenStreetMap contributors (ODbL)';

export const CITY_CENTERS = ${JSON.stringify(cityCenters, null, 2)};

export const OSM_STORES = ${JSON.stringify(out, null, 2)};
`;

  await fs.writeFile(OUT_FILE, code, 'utf8');
  console.log(`\nWritten ${OUT_FILE}`);
  console.log(`Totals -> balti: ${out.balti.length} stores | chisinau: ${out.chisinau.length} stores`);
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
