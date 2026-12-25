import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp as initAdminApp, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { STORE_CHAINS } from './src/data/chains.js';
import { SEED_PRODUCTS, SEED_OFFERS } from './src/data/seedCatalog.js';
import { searchLiveMoldovaCatalog } from './src/server/moldovaRetailApi.js';

const ADMIN_EMAIL = 'denisperju06@gmail.com';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(__dirname, '.env'));
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);
const adminApp = getApps().length
  ? getApps()[0]
  : initAdminApp({ projectId: firebaseConfig.projectId });
const adminDb = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
const adminAuth = getAdminAuth(adminApp);

async function isVerifiedAdminRequest(req) {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return false;
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    return decoded.email === ADMIN_EMAIL && decoded.email_verified === true;
  } catch {
    return false;
  }
}

let seedPromise = null;
let catalogCache = { data: null, expiresAt: 0 };

async function ensureCatalogSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const targetVersionAt = SEED_PRODUCTS[0]?.updatedAt || '';
      const lastSeedId = SEED_PRODUCTS[SEED_PRODUCTS.length - 1]?.id || '';
      const [sampleDoc, lastDoc] = await Promise.all([
        adminDb.collection('catalog_products').doc('paine_franzela').get(),
        lastSeedId ? adminDb.collection('catalog_products').doc(lastSeedId).get() : Promise.resolve(null),
      ]);

      const upToDate =
        sampleDoc.exists &&
        sampleDoc.data()?.imageUrl &&
        sampleDoc.data()?.updatedAt === targetVersionAt &&
        (!('emoji' in (sampleDoc.data() || {}))) &&
        (!lastDoc || lastDoc.exists);
      if (upToDate) return;

      const existingOffersSnap = await adminDb.collection('catalog_offers').get();
      const protectedOfferIds = new Set();
      for (const d of existingOffersSnap.docs) {
        const src = String(d.data()?.source || '');
        if (src === 'Admin manual' || src === 'Propus utilizator (aprobat)') {
          protectedOfferIds.add(d.id);
        }
      }

      const batchSize = 400;
      const allOps = [
        ...SEED_PRODUCTS.map((p) => ({ col: 'catalog_products', id: p.id, data: p, merge: false })),
        ...SEED_OFFERS
          .filter((o) => !protectedOfferIds.has(o.id))
          .map((o) => ({ col: 'catalog_offers', id: o.id, data: o, merge: false })),
      ];

      for (let i = 0; i < allOps.length; i += batchSize) {
        const batch = adminDb.batch();
        for (const item of allOps.slice(i, i + batchSize)) {
          batch.set(adminDb.collection(item.col).doc(item.id), item.data, { merge: item.merge });
        }
        await batch.commit();
      }
      catalogCache = { data: null, expiresAt: 0 };
      console.log(
        `Synced v2 catalog (${SEED_PRODUCTS.length} products, ${allOps.length - SEED_PRODUCTS.length} offers; preserved ${protectedOfferIds.size} admin offers) into ${firebaseConfig.firestoreDatabaseId}.`
      );
    } catch (err) {
      console.error('Firestore seed/upgrade failed (will serve fallback):', err?.message || err);
    } finally {
      seedPromise = null;
    }
  })();
  return seedPromise;
}

const app = express();
app.use(express.json({ limit: '20kb' }));

const TRAVEL_MODES = new Set(['DRIVE', 'WALK', 'BICYCLE', 'TRANSIT', 'TWO_WHEELER']);
const MODE_ALIAS = { DRIVING: 'DRIVE', WALKING: 'WALK', BICYCLING: 'BICYCLE' };
const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,256}$/;

const toLatLng = (c) => {
  const latitude = c?.latitude ?? c?.lat;
  const longitude = c?.longitude ?? c?.lng;
  return Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180
    ? { latitude, longitude }
    : null;
};

const toWaypoint = (w) => {
  if (typeof w === 'string' && w.trim() && w.length <= 300) {
    return { address: w.trim() };
  }
  const placeId = typeof w?.placeId === 'string' ? w.placeId.replace(/^places\//, '') : '';
  if (PLACE_ID_RE.test(placeId)) return { placeId };
  const latLng = toLatLng(w);
  return latLng ? { location: { latLng } } : null;
};

async function callMapsApi({ url, fieldMask, body }) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Missing GOOGLE_MAPS_API_KEY on server.' };
  }
  try {
    const resp = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        error: data?.error?.message ?? data?.error_message ?? `Maps API error (${resp.status}).`,
      };
    }
    return { ok: true, status: 200, data };
  } catch {
    return { ok: false, status: 502, error: 'Failed to reach Google Maps API.' };
  }
}

async function forwardMaps(res, opts) {
  const r = await callMapsApi(opts);
  if (!r.ok) return res.status(r.status).json({ error: r.error });
  return res.status(200).json(r.data);
}

// Public catalog endpoint served from Firestore (so visitors can browse without login)
app.get('/api/catalog', async (req, res) => {
  const wantsRefresh = req.query?.refresh === '1';
  const allowRefresh = wantsRefresh ? await isVerifiedAdminRequest(req) : false;
  if (!allowRefresh && catalogCache.data && Date.now() < catalogCache.expiresAt) {
    return res.json(catalogCache.data);
  }
  try {
    await ensureCatalogSeeded();
    const [prodSnap, offerSnap] = await Promise.all([
      adminDb.collection('catalog_products').get(),
      adminDb.collection('catalog_offers').get(),
    ]);
    const products = prodSnap.empty
      ? SEED_PRODUCTS
      : prodSnap.docs.map((d) => ({ ...d.data(), id: d.id }));
    const offers = offerSnap.empty
      ? SEED_OFFERS
      : offerSnap.docs.map((d) => ({ ...d.data(), id: d.id }));
    const payload = { products, offers, chains: STORE_CHAINS, syncedFromDb: !prodSnap.empty };
    catalogCache = { data: payload, expiresAt: Date.now() + 60_000 };
    return res.json(payload);
  } catch (err) {
    console.error('Error reading catalog from Firestore:', err?.message || err);
    return res.json({
      products: SEED_PRODUCTS,
      offers: SEED_OFFERS,
      chains: STORE_CHAINS,
      syncedFromDb: false,
    });
  }
});

// Invalidate catalog cache after admin updates (verified admin ID token required)
app.post('/api/catalog/invalidate', async (req, res) => {
  const ok = await isVerifiedAdminRequest(req);
  if (!ok) return res.status(403).json({ error: 'Admin authentication required.' });
  catalogCache = { data: null, expiresAt: 0 };
  return res.json({ ok: true });
});

// Short-lived in-memory cache per city for live Google Places API (New) results (max 6h << 30-day ToS limit)
const storesCache = new Map();
const STORES_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cityCenterCache = new Map();

async function getCityViewport(cityId) {
  if (cityCenterCache.has(cityId)) return cityCenterCache.get(cityId);
  const query = cityId === 'chisinau' ? 'Chișinău, Moldova' : 'Bălți, Moldova';
  const u = new URL('https://geocode.googleapis.com/v4/geocode/address');
  u.searchParams.set('address.addressLines', query);
  const r = await callMapsApi({
    url: u.toString(),
    fieldMask: 'results.location,results.viewport',
  });
  if (r.ok && r.data?.results?.[0]?.location) {
    const loc = r.data.results[0].location;
    const center = { latitude: loc.latitude, longitude: loc.longitude };
    cityCenterCache.set(cityId, center);
    return center;
  }
  return null;
}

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

app.get('/api/stores', async (req, res) => {
  const city = req.query?.city === 'chisinau' ? 'chisinau' : 'balti';
  const cached = storesCache.get(city);
  if (cached && Date.now() < cached.expiresAt) {
    return res.json(cached.payload);
  }

  const cityName = city === 'chisinau' ? 'Chișinău' : 'Bălți';
  const center = await getCityViewport(city);
  const radius = city === 'chisinau' ? 14000 : 9000;
  const chains = STORE_CHAINS.filter((c) => c.cities.includes(city));
  const seenPlaceIds = new Set();
  const branches = [];
  let firstError = null;
  let fatalStop = false;

  // Query chains in small batches of 4; halt immediately on 403/429/400 (no retries)
  for (let i = 0; i < chains.length && !fatalStop; i += 4) {
    const batch = chains.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async (chain) => {
        const body = {
          textQuery: `${chain.searchQuery} ${cityName} Moldova`,
          languageCode: 'ro',
          regionCode: 'MD',
          pageSize: 6,
          ...(center ? { locationBias: { circle: { center, radius } } } : {}),
        };
        const r = await callMapsApi({
          url: 'https://places.googleapis.com/v1/places:searchText',
          fieldMask:
            'places.id,places.displayName,places.formattedAddress,places.location,places.regularOpeningHours,places.currentOpeningHours',
          body,
        });
        return { chain, r };
      })
    );

    for (const { chain, r } of results) {
      if (!r.ok) {
        if (!firstError) firstError = r.error;
        if (r.status === 403 || r.status === 429 || r.status === 400) {
          fatalStop = true;
          break;
        }
        continue;
      }
      const places = r.data?.places ?? [];
      for (const p of places) {
        if (!p?.id || !p?.location) continue;
        if (seenPlaceIds.has(p.id)) continue;

        const displayName = p.displayName?.text || chain.name;
        const addr = p.formattedAddress || '';
        const nameLower = displayName.toLowerCase();
        const addrLower = addr.toLowerCase();

        // Filter out unrelated far-away places from broad text matches
        if (center) {
          const dist = haversineMeters(
            center.latitude,
            center.longitude,
            p.location.latitude,
            p.location.longitude
          );
          if (dist > radius * 1.45) continue;
        }

        // Check basic name relevance so random shops don't hijack a chain
        const chainTokens = chain.id.replace('_', ' ').split(' ');
        const matchedToken =
          chainTokens.some((t) => t.length >= 3 && nameLower.includes(t)) ||
          nameLower.includes(chain.name.toLowerCase().split(' ')[0]) ||
          (chain.id === 'casa_curata' && (nameLower.includes('curat') || nameLower.includes('curăț'))) ||
          (chain.id === 'victoria' && nameLower.includes('victoria')) ||
          (chain.id === 'nr1' && (nameLower.includes('nr1') || nameLower.includes('nr.1') || nameLower.includes('nr 1') || nameLower.includes('numarul 1'))) ||
          addrLower.includes(city === 'balti' ? 'bălți' : 'chișinău') ||
          addrLower.includes(city === 'balti' ? 'balti' : 'chisinau');

        if (!matchedToken) continue;

        seenPlaceIds.add(p.id);
        branches.push({
          id: p.id,
          chainId: chain.id,
          chainName: chain.name,
          name: displayName,
          address: addr,
          position: { lat: p.location.latitude, lng: p.location.longitude },
          openNow: p.currentOpeningHours?.openNow ?? p.regularOpeningHours?.openNow,
          weekdayDescriptions:
            p.regularOpeningHours?.weekdayDescriptions ??
            p.currentOpeningHours?.weekdayDescriptions ??
            [],
          periods: p.regularOpeningHours?.periods ?? [],
          city,
        });
      }
    }
  }

  const payload = {
    city,
    center: center ? { lat: center.latitude, lng: center.longitude } : null,
    stores: branches,
    warning: firstError,
    fetchedAt: new Date().toISOString(),
  };

  if (branches.length > 0 && !fatalStop) {
    storesCache.set(city, { payload, expiresAt: Date.now() + STORES_CACHE_TTL_MS });
  }
  return res.status(branches.length === 0 && firstError ? 502 : 200).json(payload);
});

app.get('/api/geocode', (req, res) => {
  const address = typeof req.query?.address === 'string' ? req.query.address.trim() : '';
  if (!address || address.length > 300) {
    return res.status(400).json({ error: 'address (1-300 chars) required.' });
  }
  const u = new URL('https://geocode.googleapis.com/v4/geocode/address');
  u.searchParams.set('address.addressLines', address);
  return forwardMaps(res, {
    url: u.toString(),
    fieldMask: 'results.placeId,results.formattedAddress,results.location,results.viewport',
  });
});

app.post('/api/places/search', (req, res) => {
  const textQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  if (!textQuery || textQuery.length > 200) {
    return res.status(400).json({ error: 'query (1-200 chars) required.' });
  }
  const radius = Math.min(Math.max(Number(req.body?.radiusMeters) || 8000, 1), 50000);
  const center = toLatLng(req.body?.center);
  return forwardMaps(res, {
    url: 'https://places.googleapis.com/v1/places:searchText',
    fieldMask: 'places.id,places.displayName,places.formattedAddress,places.location',
    body: {
      textQuery,
      pageSize: 8,
      languageCode: 'ro',
      regionCode: 'MD',
      ...(center ? { locationBias: { circle: { center, radius } } } : {}),
    },
  });
});

app.post('/api/places/autocomplete', (req, res) => {
  const input = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
  if (input.length < 2 || input.length > 200) {
    return res.status(400).json({ error: 'input (2-200 chars) required.' });
  }
  const sessionToken =
    typeof req.body?.sessionToken === 'string' && req.body.sessionToken.length <= 128
      ? req.body.sessionToken
      : undefined;
  return forwardMaps(res, {
    url: 'https://places.googleapis.com/v1/places:autocomplete',
    fieldMask: 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
    body: {
      input,
      includedRegionCodes: ['md'],
      languageCode: 'ro',
      ...(sessionToken ? { sessionToken } : {}),
    },
  });
});

app.get('/api/places/:placeId', (req, res) => {
  const placeId = String(req.params.placeId).replace(/^places\//, '');
  if (!PLACE_ID_RE.test(placeId)) {
    return res.status(400).json({ error: 'Invalid placeId.' });
  }
  const u = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
  if (typeof req.query.sessionToken === 'string' && req.query.sessionToken.length <= 128) {
    u.searchParams.set('sessionToken', req.query.sessionToken);
  }
  return forwardMaps(res, {
    url: u.toString(),
    fieldMask: 'id,displayName,formattedAddress,location,viewport',
  });
});

app.post('/api/routes', (req, res) => {
  const origin = toWaypoint(req.body?.origin);
  const destination = toWaypoint(req.body?.destination);
  const raw =
    req.body?.travelMode === undefined
      ? 'DRIVE'
      : typeof req.body.travelMode === 'string'
        ? req.body.travelMode.toUpperCase()
        : '';
  const travelMode = MODE_ALIAS[raw] ?? raw;
  if (!origin || !destination || !TRAVEL_MODES.has(travelMode)) {
    return res.status(400).json({ error: 'Valid origin, destination, and travelMode required.' });
  }

  const rawIntermediates = Array.isArray(req.body?.intermediates) ? req.body.intermediates : [];
  if (rawIntermediates.length > 8) {
    return res.status(400).json({ error: 'Maximum 8 intermediate waypoints allowed.' });
  }
  const intermediates = rawIntermediates.map(toWaypoint).filter(Boolean);
  if (intermediates.length !== rawIntermediates.length) {
    return res.status(400).json({ error: 'Invalid intermediate waypoint.' });
  }

  const optimizeWaypointOrder =
    Boolean(req.body?.optimizeWaypointOrder) &&
    intermediates.length > 1 &&
    travelMode !== 'TRANSIT';

  return forwardMaps(res, {
    url: 'https://routes.googleapis.com/directions/v2:computeRoutes',
    fieldMask:
      'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.optimizedIntermediateWaypointIndex,routes.legs.distanceMeters,routes.legs.duration',
    body: {
      origin,
      destination,
      ...(intermediates.length > 0 ? { intermediates } : {}),
      travelMode,
      ...(optimizeWaypointOrder ? { optimizeWaypointOrder: true } : {}),
      ...(travelMode === 'DRIVE' ? { routingPreference: 'TRAFFIC_AWARE' } : {}),
    },
  });
});

app.get('/api/live-deals', async (req, res) => {
  const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 80) {
    return res.status(400).json({ error: 'q (2-80 chars) required.' });
  }
  const city = req.query?.city === 'chisinau' ? 'chisinau' : 'balti';
  const lang = req.query?.lang === 'ru' ? 'ru' : req.query?.lang === 'en' ? 'en' : 'ro';
  try {
    const results = await searchLiveMoldovaCatalog({ query: q, city, lang });
    return res.json({ query: q, city, results });
  } catch {
    return res.status(502).json({ error: 'Live catalog lookup failed.' });
  }
});

app.get('/api/maps-config', (_req, res) => {
  return res.json({
    apiKey: process.env.GOOGLE_MAPS_CLIENT_KEY || '',
    mapId: process.env.GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
  });
});

const ALLOWED_IMAGE_HOSTS = new Set([
  'img1.zakaz.md',
  'img2.zakaz.md',
  'img3.zakaz.md',
  'jysk.md',
  'bucuria.md',
  'i.simpalsmedia.com',
  'cdn.mooldo.com',
  'images.openfoodfacts.org',
  'images.openfoodfacts.net',
]);

const IMG_CACHE_MAX_ENTRIES = 450;
const IMG_CACHE_MAX_BYTES = 25 * 1024 * 1024;
const IMG_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const IMG_MAX_SINGLE_BYTES = 4 * 1024 * 1024;
const IMG_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const imageCache = new Map();
let imageCacheBytes = 0;
const inflightImages = new Map();

function parseAllowedImageUrl(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 1024) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password || parsed.port) return null;
  if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  return parsed.toString();
}

function getCachedImage(url) {
  const hit = imageCache.get(url);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    imageCache.delete(url);
    imageCacheBytes = Math.max(0, imageCacheBytes - hit.buffer.length);
    return null;
  }
  // Refresh LRU position
  imageCache.delete(url);
  imageCache.set(url, hit);
  return hit;
}

function setCachedImage(url, contentType, buffer) {
  if (!buffer || buffer.length === 0 || buffer.length > IMG_MAX_SINGLE_BYTES) return;
  while (
    (imageCache.size >= IMG_CACHE_MAX_ENTRIES || imageCacheBytes + buffer.length > IMG_CACHE_MAX_BYTES) &&
    imageCache.size > 0
  ) {
    const oldestKey = imageCache.keys().next().value;
    if (!oldestKey) break;
    const oldVal = imageCache.get(oldestKey);
    imageCache.delete(oldestKey);
    if (oldVal) imageCacheBytes = Math.max(0, imageCacheBytes - oldVal.buffer.length);
  }
  imageCache.set(url, { contentType, buffer, expiresAt: Date.now() + IMG_CACHE_TTL_MS });
  imageCacheBytes += buffer.length;
}

async function fetchAllowedImage(startUrl) {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= 2; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    let resp;
    try {
      resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': IMG_USER_AGENT,
          Accept: 'image/jpeg,image/png,image/webp,image/*,*/*;q=0.8',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc || hop === 2) return null;
      let nextUrl;
      try {
        nextUrl = new URL(loc, currentUrl).toString();
      } catch {
        return null;
      }
      const validatedNext = parseAllowedImageUrl(nextUrl);
      if (!validatedNext) return null;
      currentUrl = validatedNext;
      continue;
    }

    if (resp.status !== 200) return null;
    const rawCt = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!rawCt.startsWith('image/')) return null;

    const declaredLen = Number(resp.headers.get('content-length') || '0');
    if (declaredLen > IMG_MAX_SINGLE_BYTES) return null;

    const ab = await resp.arrayBuffer();
    if (ab.byteLength === 0 || ab.byteLength > IMG_MAX_SINGLE_BYTES) return null;
    return { contentType: rawCt, buffer: Buffer.from(ab) };
  }
  return null;
}

app.get('/api/img', async (req, res) => {
  const safeUrl = parseAllowedImageUrl(req.query?.u);
  if (!safeUrl) {
    return res.status(400).json({ error: 'Invalid or disallowed image URL.' });
  }

  const cached = getCachedImage(safeUrl);
  if (cached) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(cached.buffer);
  }

  let pending = inflightImages.get(safeUrl);
  if (!pending) {
    pending = fetchAllowedImage(safeUrl)
      .then((result) => {
        if (result) setCachedImage(safeUrl, result.contentType, result.buffer);
        return result;
      })
      .finally(() => {
        inflightImages.delete(safeUrl);
      });
    inflightImages.set(safeUrl, pending);
  }

  try {
    const result = await pending;
    if (!result) return res.status(404).end();
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(result.buffer);
  } catch {
    return res.status(502).end();
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(
  express.static(distDir, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  res.setHeader('Cache-Control', 'no-cache');
  return res.sendFile(path.join(distDir, 'index.html'), (err) => err && next());
});

const portArg = process.argv.find((a) => a.startsWith('--port='))?.split('=')[1];
const port = Number(process.env.PORT || portArg) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Listening on http://localhost:${port}`);
});
