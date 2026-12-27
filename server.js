import path from 'node:path';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp as initAdminApp, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { STORE_CHAINS } from './src/data/chains.js';
import { SEED_PRODUCTS, SEED_OFFERS } from './src/data/seedCatalog.js';
import { OSM_STORES, CITY_CENTERS, OSM_ATTRIBUTION } from './src/data/osmStores.js';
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
        `Synced catalog (${SEED_PRODUCTS.length} products, ${allOps.length - SEED_PRODUCTS.length} offers; preserved ${protectedOfferIds.size} admin offers) into ${firebaseConfig.firestoreDatabaseId}.`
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
  const latLng = toLatLng(w);
  if (latLng) return { location: { latLng } };
  const placeId = typeof w?.placeId === 'string' ? w.placeId.replace(/^places\//, '') : '';
  if (PLACE_ID_RE.test(placeId) && !placeId.startsWith('osm_')) return { placeId };
  return null;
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

function sendCatalogBuffer(req, res, entry) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('Cache-Control', 'public, max-age=60');
  const ae = String(req.headers['accept-encoding'] || '');
  if (entry.gzipBuf && /\bgzip\b/i.test(ae)) {
    res.setHeader('Content-Encoding', 'gzip');
    return res.status(200).send(entry.gzipBuf);
  }
  return res.status(200).send(entry.rawBuf);
}

// Public catalog endpoint served from Firestore (so visitors can browse without login)
app.get('/api/catalog', async (req, res) => {
  const wantsRefresh = req.query?.refresh === '1';
  const allowRefresh = wantsRefresh ? await isVerifiedAdminRequest(req) : false;
  if (!allowRefresh && catalogCache.rawBuf && Date.now() < catalogCache.expiresAt) {
    return sendCatalogBuffer(req, res, catalogCache);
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
    const rawBuf = Buffer.from(JSON.stringify(payload), 'utf8');
    const gzipBuf = gzipSync(rawBuf);
    catalogCache = { data: payload, rawBuf, gzipBuf, expiresAt: Date.now() + 120_000 };
    return sendCatalogBuffer(req, res, catalogCache);
  } catch (err) {
    console.error('Error reading catalog from Firestore:', err?.message || err);
    const fallback = Buffer.from(
      JSON.stringify({
        products: SEED_PRODUCTS,
        offers: SEED_OFFERS,
        chains: STORE_CHAINS,
        syncedFromDb: false,
      }),
      'utf8'
    );
    return sendCatalogBuffer(req, res, { rawBuf: fallback, gzipBuf: gzipSync(fallback) });
  }
});

// Invalidate catalog cache after admin updates (verified admin ID token required)
app.post('/api/catalog/invalidate', async (req, res) => {
  const ok = await isVerifiedAdminRequest(req);
  if (!ok) return res.status(403).json({ error: 'Admin authentication required.' });
  catalogCache = { data: null, rawBuf: null, gzipBuf: null, expiresAt: 0 };
  return res.json({ ok: true });
});

// In-memory cache for OSM fallback autocomplete place IDs
const osmPlaceCache = new Map();
const OSM_UA = 'CosSmartMD/1.0 (https://github.com/preferenc3/shopping)';

function setOsmPlace(id, entry) {
  if (osmPlaceCache.size > 300) {
    const oldest = osmPlaceCache.keys().next().value;
    if (oldest) osmPlaceCache.delete(oldest);
  }
  osmPlaceCache.set(id, entry);
}

async function nominatimSearch(query, limit = 5) {
  const u = new URL('https://nominatim.openstreetmap.org/search');
  u.searchParams.set('q', query);
  u.searchParams.set('countrycodes', 'md');
  u.searchParams.set('format', 'json');
  u.searchParams.set('addressdetails', '1');
  u.searchParams.set('limit', String(limit));
  const resp = await fetch(u.toString(), {
    headers: { 'User-Agent': OSM_UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) return [];
  const data = await resp.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

// Serve verified OpenStreetMap store directory instantly with zero Google Places quota usage
app.get('/api/stores', (req, res) => {
  const city = req.query?.city === 'chisinau' ? 'chisinau' : 'balti';
  return res.json({
    city,
    center: CITY_CENTERS[city],
    stores: OSM_STORES[city] || [],
    warning: null,
    source: 'openstreetmap',
    attribution: OSM_ATTRIBUTION,
    fetchedAt: new Date().toISOString(),
  });
});

app.get('/api/geocode', async (req, res) => {
  const address = typeof req.query?.address === 'string' ? req.query.address.trim() : '';
  if (!address || address.length > 300) {
    return res.status(400).json({ error: 'address (1-300 chars) required.' });
  }
  const u = new URL('https://geocode.googleapis.com/v4/geocode/address');
  u.searchParams.set('address.addressLines', address);
  const r = await callMapsApi({
    url: u.toString(),
    fieldMask: 'results.placeId,results.formattedAddress,results.location,results.viewport',
  });
  if (r.ok) return res.status(200).json(r.data);

  if (r.status === 429 || r.status === 403) {
    try {
      const hits = await nominatimSearch(address, 3);
      const results = hits
        .map((h) => {
          const lat = Number(h.lat);
          const lng = Number(h.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          return {
            formattedAddress: String(h.display_name || address),
            location: { latitude: lat, longitude: lng },
          };
        })
        .filter(Boolean);
      if (results.length > 0) return res.status(200).json({ results, source: 'openstreetmap' });
    } catch {
      // Fall through to original error
    }
  }
  return res.status(r.status).json({ error: r.error });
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

app.post('/api/places/autocomplete', async (req, res) => {
  const input = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
  if (input.length < 2 || input.length > 200) {
    return res.status(400).json({ error: 'input (2-200 chars) required.' });
  }
  const sessionToken =
    typeof req.body?.sessionToken === 'string' && req.body.sessionToken.length <= 128
      ? req.body.sessionToken
      : undefined;
  const r = await callMapsApi({
    url: 'https://places.googleapis.com/v1/places:autocomplete',
    fieldMask: 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text',
    body: {
      input,
      includedRegionCodes: ['md'],
      languageCode: 'ro',
      ...(sessionToken ? { sessionToken } : {}),
    },
  });
  if (r.ok) return res.status(200).json(r.data);

  if (r.status === 429 || r.status === 403) {
    try {
      const hits = await nominatimSearch(input, 5);
      const suggestions = [];
      for (const h of hits) {
        const lat = Number(h.lat);
        const lng = Number(h.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const id = `osm_${String(h.osm_type || 'n')[0]}${String(h.osm_id || Math.round(lat * 1e5))}`.replace(/[^A-Za-z0-9_-]/g, '');
        const text = String(h.display_name || input);
        setOsmPlace(id, {
          id,
          formattedAddress: text,
          location: { latitude: lat, longitude: lng },
        });
        suggestions.push({
          placePrediction: {
            placeId: id,
            text: { text },
          },
        });
      }
      return res.status(200).json({ suggestions, source: 'openstreetmap' });
    } catch {
      // Fall through to original error
    }
  }
  return res.status(r.status).json({ error: r.error });
});

app.get('/api/places/:placeId', (req, res) => {
  const placeId = String(req.params.placeId).replace(/^places\//, '');
  if (!PLACE_ID_RE.test(placeId)) {
    return res.status(400).json({ error: 'Invalid placeId.' });
  }
  const osmHit = osmPlaceCache.get(placeId);
  if (osmHit) {
    return res.status(200).json(osmHit);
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

const routeCache = new Map();
const ROUTE_CACHE_MAX = 200;
const ROUTE_CACHE_TTL_MS = 30 * 60 * 1000;

function getCachedRoute(key) {
  const hit = routeCache.get(key);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    routeCache.delete(key);
    return null;
  }
  routeCache.delete(key);
  routeCache.set(key, hit);
  return hit.data;
}

function setCachedRoute(key, data) {
  while (routeCache.size >= ROUTE_CACHE_MAX && routeCache.size > 0) {
    const oldest = routeCache.keys().next().value;
    if (!oldest) break;
    routeCache.delete(oldest);
  }
  routeCache.set(key, { data, expiresAt: Date.now() + ROUTE_CACHE_TTL_MS });
}

async function osrmFallbackRoute(points, travelMode) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const coords = points.map((p) => `${p.longitude},${p.latitude}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=polyline`;
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': OSM_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (data?.code !== 'Ok' || !data?.routes?.[0]?.geometry) return null;
    const dist = Math.round(Number(data.routes[0].distance) || 0);
    const durSec =
      travelMode === 'WALK'
        ? Math.max(60, Math.round(dist / 1.333))
        : Math.max(60, Math.round(Number(data.routes[0].duration) || 0));
    return {
      routes: [
        {
          distanceMeters: dist,
          duration: `${durSec}s`,
          polyline: { encodedPolyline: data.routes[0].geometry },
        },
      ],
      source: 'osrm',
    };
  } catch {
    return null;
  }
}

app.post('/api/routes', async (req, res) => {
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

  const originLatLng = toLatLng(req.body?.origin);
  const destLatLng = toLatLng(req.body?.destination);
  const interLatLngs = rawIntermediates.map(toLatLng);
  const allAreCoords = Boolean(originLatLng && destLatLng && interLatLngs.every(Boolean));
  const allCoordPoints = allAreCoords ? [originLatLng, ...interLatLngs, destLatLng] : null;

  const cacheKey = `${travelMode}:${optimizeWaypointOrder ? 1 : 0}:${JSON.stringify([origin, ...intermediates, destination])}`;
  const cached = getCachedRoute(cacheKey);
  if (cached) return res.status(200).json(cached);

  const r = await callMapsApi({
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

  if (r.ok && r.data?.routes?.[0]?.polyline?.encodedPolyline) {
    setCachedRoute(cacheKey, r.data);
    return res.status(200).json(r.data);
  }

  if (allCoordPoints) {
    const osrmData = await osrmFallbackRoute(allCoordPoints, travelMode);
    if (osrmData) {
      setCachedRoute(cacheKey, osrmData);
      return res.status(200).json(osrmData);
    }
  }

  return res.status(r.status || 502).json({ error: r.error || 'Routing unavailable.' });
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
      } else if (
        filePath.includes(`${path.sep}assets${path.sep}`) ||
        filePath.includes(`${path.sep}product-images${path.sep}`) ||
        filePath.includes(`${path.sep}store-logos${path.sep}`)
      ) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (
          filePath.includes(`${path.sep}product-images${path.sep}`) ||
          filePath.includes(`${path.sep}store-logos${path.sep}`)
        ) {
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
          res.setHeader('Access-Control-Allow-Origin', '*');
        }
      }
    },
  })
);
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  if (
    req.path.startsWith('/product-images/') ||
    req.path.startsWith('/store-logos/') ||
    req.path.startsWith('/assets/')
  ) {
    return res.status(404).end();
  }
  res.setHeader('Cache-Control', 'no-cache');
  return res.sendFile(path.join(distDir, 'index.html'), (err) => err && next());
});

const portArg = process.argv.find((a) => a.startsWith('--port='))?.split('=')[1];
const port = Number(process.env.PORT || portArg) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Listening on http://localhost:${port}`);
});
