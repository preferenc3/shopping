import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingCart,
  MapPin,
  Clock,
  Car,
  Footprints,
  Search,
  CreditCard,
  History,
  ShieldCheck,
  Sun,
  Moon,
  Plus,
  Minus,
  Trash2,
  Share2,
  Navigation,
  CheckSquare,
  Square,
  Sparkles,
  Tag,
  Edit3,
  Store,
  Layers,
  Crosshair,
  BookmarkCheck,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { PRODUCT_CATEGORIES, STORE_CHAINS, getChainById } from './data/chains.js';
import { getProductName, getPromoLabel, t } from './i18n/translations';
import {
  decodeShareFromUrl,
  encodeShareUrl,
  getAllCardImages,
  loadCart,
  loadHistory,
  loadPrefs,
  saveCart,
  saveHistory,
  savePrefs,
  type LocalPrefs,
} from './storage/localDb';
import {
  buildOptimizationPlan,
  calcFuelCost,
  getOfferEffectiveUnit,
  isBranchOpenAt,
} from './engine/optimizer';
import { RouteMap } from './components/RouteMap';
import { CardsModal } from './components/CardsModal';
import { HistoryModal } from './components/HistoryModal';
import { ProposePriceModal } from './components/ProposePriceModal';
import { AdminModal } from './components/AdminModal';
import { OnboardingModal } from './components/OnboardingModal';
import type {
  BrowseMode,
  CartItem,
  CatalogOffer,
  CatalogProduct,
  CityId,
  Language,
  LatLng,
  OptimizeMode,
  PurchaseHistoryEntry,
  ReceiptPlan,
  StoreBranch,
} from './types';

function parseDurationMinutes(dur?: string): number {
  if (!dur) return 0;
  const m = /^(\d+(?:\.\d+)?)s$/.exec(dur);
  if (!m) return 0;
  return Math.max(1, Math.round(Number(m[1]) / 60));
}

export default function App() {
  const [prefs, setPrefs] = useState<LocalPrefs>(() => loadPrefs());
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [history, setHistory] = useState<PurchaseHistoryEntry[]>(() => loadHistory());
  const [cardImages, setCardImages] = useState<Record<string, string>>({});
  const [user, setUser] = useState<User | null>(null);

  // Catalog from Firestore via /api/catalog
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [offers, setOffers] = useState<CatalogOffer[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Stores from live Google Places API via /api/stores
  const [cityCenter, setCityCenter] = useState<LatLng>({ lat: 47.7617, lng: 27.9289 });
  const [branches, setBranches] = useState<StoreBranch[]>([]);
  const [loadingStores, setLoadingStores] = useState(false);
  const [storesWarning, setStoresWarning] = useState<string | null>(null);

  // Address autocomplete state
  const [addrQuery, setAddrQuery] = useState('');
  const [addrSuggestions, setAddrSuggestions] = useState<{ placeId: string; text: string }[]>([]);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const sessionTokenRef = useRef<string | null>(null);

  // Filters & browsing state
  const [browseMode, setBrowseMode] = useState<BrowseMode>('universal');
  const [selectedChainFilter, setSelectedChainFilter] = useState<string>('local');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [timeMode, setTimeMode] = useState<'now' | 'custom'>('now');
  const [customDateTime, setCustomDateTime] = useState<string>(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [optimizeMode, setOptimizeMode] = useState<OptimizeMode>('optimal');
  const [activeReceiptTab, setActiveReceiptTab] = useState<'standard' | 'recommended'>('standard');
  const [inStoreChecked, setInStoreChecked] = useState<Record<string, boolean>>({});
  const [inStoreMode, setInStoreMode] = useState(false);

  // Real Google Routes state
  const [realRouteInfo, setRealRouteInfo] = useState<{
    key: string;
    distanceKm: number;
    durationMinutes: number;
    encodedPolyline?: string;
    error?: string;
  } | null>(null);

  // Modals & toast
  const [showCardsModal, setShowCardsModal] = useState(false);
  const [qrViewerChainId, setQrViewerChainId] = useState<string | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [proposeTarget, setProposeTarget] = useState<CatalogProduct | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const lang: Language = prefs.lang;
  const cur = t(lang, 'currencyShort');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  // Theme class sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', prefs.theme === 'dark');
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    saveCart(cart);
  }, [cart]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  // Load IndexedDB card images
  useEffect(() => {
    void getAllCardImages().then(setCardImages);
  }, []);

  // Check URL ?share= on initial load
  useEffect(() => {
    const shared = decodeShareFromUrl();
    if (shared) {
      setPrefs((prev) => ({ ...prev, city: shared.city, onboardingDone: true }));
      setCart(shared.cart);
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('share');
      window.history.replaceState({}, '', cleanUrl.toString());
      showToast(t(prefs.lang, 'sharedCartLoaded'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch catalog from Firestore via backend
  const fetchCatalog = useCallback(async (refresh = false, idToken?: string) => {
    setLoadingCatalog(true);
    try {
      const headers: Record<string, string> = idToken ? { Authorization: `Bearer ${idToken}` } : {};
      const resp = await fetch(refresh ? '/api/catalog?refresh=1' : '/api/catalog', { headers });
      const data = await resp.json();
      setProducts(Array.isArray(data.products) ? data.products : []);
      setOffers(Array.isArray(data.offers) ? data.offers : []);
    } catch {
      showToast('Eroare la încărcarea catalogului.');
    } finally {
      setLoadingCatalog(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Fetch live stores for current city via Google Places API proxy
  useEffect(() => {
    let cancelled = false;
    setLoadingStores(true);
    setStoresWarning(null);
    setRealRouteInfo(null);

    fetch(`/api/stores?city=${prefs.city}`)
      .then(async (resp) => {
        const data = await resp.json().catch(() => ({}));
        if (cancelled) return;
        if (!resp.ok && (!data.stores || data.stores.length === 0)) {
          setStoresWarning(data.error || data.warning || `Stores API error (${resp.status})`);
          setBranches([]);
          return;
        }
        if (data.center) setCityCenter(data.center);
        setBranches(Array.isArray(data.stores) ? data.stores : []);
        if (data.warning) setStoresWarning(String(data.warning));
      })
      .catch(() => {
        if (!cancelled) setStoresWarning('Nu am putut contacta serviciul de locații.');
      })
      .finally(() => {
        if (!cancelled) setLoadingStores(false);
      });

    return () => {
      cancelled = true;
    };
  }, [prefs.city]);

  // Debounced Google Places Autocomplete for starting address
  useEffect(() => {
    const q = addrQuery.trim();
    if (q.length < 3) {
      setAddrSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        sessionTokenRef.current ??= crypto.randomUUID();
        const resp = await fetch('/api/places/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: `${q}, ${prefs.city === 'chisinau' ? 'Chișinău' : 'Bălți'}`,
            sessionToken: sessionTokenRef.current,
          }),
        });
        if (!resp.ok) return;
        const data = await resp.json();
        const list = (data?.suggestions ?? [])
          .map((s: { placePrediction?: { placeId?: string; text?: { text?: string } } }) => ({
            placeId: s.placePrediction?.placeId || '',
            text: s.placePrediction?.text?.text || '',
          }))
          .filter((x: { placeId: string; text: string }) => x.placeId && x.text);
        setAddrSuggestions(list);
      } catch {
        // Ignore silent autocomplete network errors
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [addrQuery, prefs.city]);

  const handleSelectAddressSuggestion = async (placeId: string, label: string) => {
    setAddrSuggestions([]);
    setAddrQuery(label);
    try {
      const token = sessionTokenRef.current || '';
      const resp = await fetch(`/api/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(token)}`);
      sessionTokenRef.current = null;
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.location) return;
      setPrefs((prev) => ({
        ...prev,
        startLocation: { lat: data.location.latitude, lng: data.location.longitude },
        startAddress: data.formattedAddress || label,
      }));
    } catch {
      // Ignore
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsError(t(lang, 'gpsError'));
      return;
    }
    setGpsBusy(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPrefs((prev) => ({
          ...prev,
          startLocation: coords,
          startAddress: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
        }));
        setAddrQuery('');
      },
      () => {
        setGpsBusy(false);
        setGpsError(t(lang, 'gpsError'));
      },
      { timeout: 8000 }
    );
  };

  const startLocation: LatLng = prefs.startLocation ?? cityCenter;
  const targetDate: Date | null = useMemo(() => {
    if (timeMode === 'now') return null;
    const d = new Date(customDateTime);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [timeMode, customDateTime]);

  const openBranches = useMemo(
    () => branches.filter((b) => isBranchOpenAt(b, targetDate)),
    [branches, targetDate]
  );

  const ownedCardsSet = useMemo(() => new Set(prefs.ownedCards), [prefs.ownedCards]);

  // Offers indexed by product
  const offersByProduct = useMemo(() => {
    const map = new Map<string, CatalogOffer[]>();
    for (const o of offers) {
      if (o.city !== 'all' && o.city !== prefs.city) continue;
      const arr = map.get(o.productId) || [];
      arr.push(o);
      map.set(o.productId, arr);
    }
    return map;
  }, [offers, prefs.city]);

  // Filtered catalog products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (browseMode === 'store') {
        const prodOffers = offersByProduct.get(p.id) || [];
        if (!prodOffers.some((o) => o.chainId === selectedChainFilter)) return false;
      }
      if (!q) return true;
      const hay = `${p.nameRo} ${p.nameRu} ${p.nameEn} ${p.brand || ''} ${p.searchKeywords || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [products, selectedCategory, browseMode, selectedChainFilter, offersByProduct, searchQuery]);

  // Run optimization engine
  const optimization = useMemo(
    () =>
      buildOptimizationPlan({
        city: prefs.city,
        start: startLocation,
        cart,
        products,
        offers,
        branches,
        targetDate,
        mode: optimizeMode,
        transportMode: prefs.transportMode,
        consumptionLPer100Km: prefs.consumptionLPer100Km,
        fuelPricePerL: prefs.fuelPricePerL,
        ownedCards: prefs.ownedCards,
        lang,
      }),
    [
      prefs.city,
      startLocation,
      cart,
      products,
      offers,
      branches,
      targetDate,
      optimizeMode,
      prefs.transportMode,
      prefs.consumptionLPer100Km,
      prefs.fuelPricePerL,
      prefs.ownedCards,
      lang,
    ]
  );

  const activePlan: ReceiptPlan | null = useMemo(() => {
    if (!optimization) return null;
    const base =
      activeReceiptTab === 'recommended' ? optimization.recommended : optimization.standard;
    const stopKey = `${prefs.transportMode}:${startLocation.lat.toFixed(4)},${startLocation.lng.toFixed(4)}:${base.stops.map((s) => s.branch.id).join(',')}`;
    if (realRouteInfo && realRouteInfo.key === stopKey && realRouteInfo.distanceKm > 0) {
      const realFuel = calcFuelCost(
        realRouteInfo.distanceKm,
        prefs.transportMode,
        prefs.consumptionLPer100Km,
        prefs.fuelPricePerL
      );
      return {
        ...base,
        distanceKm: realRouteInfo.distanceKm,
        durationMinutes: realRouteInfo.durationMinutes,
        fuelCost: realFuel,
        realTotal: Math.round((base.goodsTotal + realFuel) * 100) / 100,
        encodedPolyline: realRouteInfo.encodedPolyline,
        isRealRoute: true,
      };
    }
    return base;
  }, [
    optimization,
    activeReceiptTab,
    realRouteInfo,
    prefs.transportMode,
    prefs.consumptionLPer100Km,
    prefs.fuelPricePerL,
    startLocation.lat,
    startLocation.lng,
  ]);

  // Fetch real road polyline & distance from /api/routes (debounced, no retry on error)
  const routeKey = useMemo(() => {
    if (!optimization) return '';
    const base =
      activeReceiptTab === 'recommended' ? optimization.recommended : optimization.standard;
    if (base.stops.length === 0) return '';
    return `${prefs.transportMode}:${startLocation.lat.toFixed(4)},${startLocation.lng.toFixed(4)}:${base.stops.map((s) => s.branch.id).join(',')}`;
  }, [optimization, activeReceiptTab, prefs.transportMode, startLocation.lat, startLocation.lng]);

  useEffect(() => {
    if (!routeKey || !optimization) return;
    if (realRouteInfo?.key === routeKey) return;
    const base =
      activeReceiptTab === 'recommended' ? optimization.recommended : optimization.standard;
    if (base.stops.length === 0) return;

    const timer = setTimeout(async () => {
      try {
        const resp = await fetch('/api/routes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin: startLocation,
            destination: startLocation,
            intermediates: base.stops.map((s) => ({ placeId: s.branch.id })),
            travelMode: prefs.transportMode === 'walk' ? 'WALK' : 'DRIVE',
            optimizeWaypointOrder: base.stops.length > 1,
          }),
        });
        const data = await resp.json().catch(() => null);
        if (!resp.ok) {
          setRealRouteInfo({
            key: routeKey,
            distanceKm: 0,
            durationMinutes: 0,
            error: data?.error || `Routes API error (${resp.status})`,
          });
          return;
        }
        const rt = data?.routes?.[0];
        if (!rt) return;
        const distKm = Math.round(((rt.distanceMeters || 0) / 1000) * 100) / 100;
        const durMin = parseDurationMinutes(rt.duration);
        setRealRouteInfo({
          key: routeKey,
          distanceKm: distKm,
          durationMinutes: durMin,
          encodedPolyline: rt.polyline?.encodedPolyline,
        });
      } catch {
        setRealRouteInfo({
          key: routeKey,
          distanceKm: 0,
          durationMinutes: 0,
          error: 'Failed to reach routing service.',
        });
      }
    }, 450);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === productId);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [...prev, { productId, qty: delta }];
      }
      const nextQty = prev[idx].qty + delta;
      if (nextQty <= 0) return prev.filter((i) => i.productId !== productId);
      return prev.map((i) => (i.productId === productId ? { ...i, qty: nextQty } : i));
    });
  };

  const getCartQty = (productId: string) => cart.find((i) => i.productId === productId)?.qty || 0;

  const toggleOwnedCard = (chainId: string) => {
    setPrefs((prev) => {
      const exists = prev.ownedCards.includes(chainId);
      return {
        ...prev,
        ownedCards: exists
          ? prev.ownedCards.filter((id) => id !== chainId)
          : [...prev.ownedCards, chainId],
      };
    });
  };

  const handleLoadDemoBasket = () => {
    setCart([
      { productId: 'paine_franzela', qty: 1 },
      { productId: 'milka_100', qty: 1 },
      { productId: 'chips_mic', qty: 1 },
      { productId: 'iaurt_grecesc', qty: 1 },
      { productId: 'bomboane_dorin', qty: 1 },
      { productId: 'capsule_masina_spalat', qty: 1 },
    ]);
    showToast('Exemplu încărcat: verifică Bonul Standard vs Recomandat și traseul!');
  };

  const handleSaveToHistory = () => {
    if (!activePlan) return;
    const entry: PurchaseHistoryEntry = {
      id: `${Date.now()}`,
      savedAt: new Date().toISOString(),
      city: prefs.city,
      stores: activePlan.stops.map((s) => s.branch.chainName),
      receiptType: activePlan.type,
      goodsTotal: activePlan.goodsTotal,
      fuelCost: activePlan.fuelCost,
      totalCost: activePlan.realTotal,
      distanceKm: activePlan.distanceKm,
      items: activePlan.items.map((it) => ({
        productId: it.product.id,
        name: getProductName(it.product, lang),
        qty: it.chosenQty,
        storeName: it.branch.chainName,
        totalPrice: it.totalPrice,
        unitPrice: it.effectiveUnitPrice,
      })),
    };
    setHistory((prev) => [entry, ...prev]);
    showToast(t(lang, 'savedHistoryOk'));
  };

  const handleShareCart = async () => {
    if (cart.length === 0) return;
    const url = encodeShareUrl(prefs.city, cart);
    const lines = cart.map((ci) => {
      const p = products.find((x) => x.id === ci.productId);
      return `• ${p ? getProductName(p, lang) : ci.productId} ×${ci.qty}`;
    });
    const text = `${t(lang, 'appName')} (${prefs.city === 'chisinau' ? t(lang, 'cityChisinau') : t(lang, 'cityBalti')}):\n${lines.join('\n')}\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: t(lang, 'appName'), text, url });
        return;
      }
    } catch {
      // User cancelled or share unsupported, fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(t(lang, 'shareCopied'));
    } catch {
      window.prompt(t(lang, 'shareBtn'), url);
    }
  };

  const totalCartItems = cart.reduce((acc, i) => acc + i.qty, 0);
  const cityChains = STORE_CHAINS.filter((c) => c.cities.includes(prefs.city));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xl dark:bg-emerald-600">
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-lg text-white shadow-xs">
              🛒
            </div>
            <div>
              <h1 className="text-base font-extrabold leading-tight tracking-tight">
                {t(lang, 'appName')}
              </h1>
              <p className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {t(lang, 'appSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* City toggle */}
            <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {(['balti', 'chisinau'] as CityId[]).map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() =>
                    setPrefs((prev) => ({
                      ...prev,
                      city: cid,
                      startLocation: null,
                      startAddress: '',
                    }))
                  }
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    prefs.city === cid
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {cid === 'balti' ? t(lang, 'cityBalti') : t(lang, 'cityChisinau')}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setQrViewerChainId(null);
                setShowCardsModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <CreditCard className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden md:inline">{t(lang, 'cardsBtn')}</span>
              <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                {prefs.ownedCards.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <History className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden md:inline">{t(lang, 'historyBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdminModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden lg:inline">{t(lang, 'adminBtn')}</span>
            </button>

            {/* Language selector */}
            <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {(['ro', 'ru', 'en'] as Language[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setPrefs((prev) => ({ ...prev, lang: l }))}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold uppercase ${
                    lang === l
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() =>
                setPrefs((prev) => ({
                  ...prev,
                  theme: prev.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
              title={prefs.theme === 'dark' ? t(lang, 'lightLabel') : t(lang, 'darkLabel')}
            >
              {prefs.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5">
        {/* Control Bar: Location, Time, Transport */}
        <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          {/* Location picker */}
          <div className="relative space-y-1.5 lg:col-span-5">
            <label className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                {t(lang, 'yourLocation')}
              </span>
              <span className="text-[11px] font-medium text-emerald-600">
                {loadingStores ? t(lang, 'noStoresLoaded') : `${openBranches.length} ${t(lang, 'openOnlyCount')}`}
              </span>
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={addrQuery}
                  onChange={(e) => setAddrQuery(e.target.value)}
                  placeholder={prefs.startAddress || t(lang, 'searchAddressPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                {addrSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {addrSuggestions.map((s) => (
                      <button
                        key={s.placeId}
                        type="button"
                        onClick={() => void handleSelectAddressSuggestion(s.placeId, s.text)}
                        className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:border-slate-800 dark:hover:bg-slate-800"
                      >
                        {s.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleUseGps}
                disabled={gpsBusy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {gpsBusy ? t(lang, 'gpsLoading') : t(lang, 'useGps')}
              </button>
            </div>
            {gpsError && <p className="text-[11px] text-rose-600">{gpsError}</p>}
            {storesWarning && (
              <div role="alert" className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{storesWarning}</span>
              </div>
            )}
          </div>

          {/* Shopping time */}
          <div className="space-y-1.5 lg:col-span-3">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-sky-600" />
              {t(lang, 'shoppingTime')}
            </label>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setTimeMode('now')}
                className={`rounded-xl px-3 py-2 text-xs font-bold ${
                  timeMode === 'now'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t(lang, 'timeNow')}
              </button>
              <button
                type="button"
                onClick={() => setTimeMode('custom')}
                className={`rounded-xl px-3 py-2 text-xs font-bold ${
                  timeMode === 'custom'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t(lang, 'timeCustom')}
              </button>
            </div>
            {timeMode === 'custom' && (
              <input
                type="datetime-local"
                value={customDateTime}
                onChange={(e) => setCustomDateTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            )}
          </div>

          {/* Transport & fuel math */}
          <div className="space-y-1.5 lg:col-span-4">
            <label className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>{t(lang, 'transportLabel')}</span>
              {prefs.transportMode === 'car' && (
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  {((prefs.consumptionLPer100Km * prefs.fuelPricePerL) / 100).toFixed(2)} {cur}/{t(lang, 'kmUnit')}
                </span>
              )}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, transportMode: 'car' }))}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                    prefs.transportMode === 'car'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  <Car className="h-3.5 w-3.5" /> {t(lang, 'modeCar')}
                </button>
                <button
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, transportMode: 'walk' }))}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                    prefs.transportMode === 'walk'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  <Footprints className="h-3.5 w-3.5" /> {t(lang, 'modeWalk')}
                </button>
              </div>
              {prefs.transportMode === 'car' && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="number"
                    step="0.5"
                    min="3"
                    max="25"
                    value={prefs.consumptionLPer100Km}
                    onChange={(e) =>
                      setPrefs((p) => ({
                        ...p,
                        consumptionLPer100Km: Math.max(1, Number(e.target.value) || 7.5),
                      }))
                    }
                    className="w-14 rounded-lg border border-slate-300 bg-slate-50 px-1.5 py-1 font-bold dark:border-slate-700 dark:bg-slate-800"
                    title={t(lang, 'consumptionLabel')}
                  />
                  <span className="text-slate-500">L/100</span>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    max="60"
                    value={prefs.fuelPricePerL}
                    onChange={(e) =>
                      setPrefs((p) => ({
                        ...p,
                        fuelPricePerL: Math.max(1, Number(e.target.value) || 28),
                      }))
                    }
                    className="w-14 rounded-lg border border-slate-300 bg-slate-50 px-1.5 py-1 font-bold dark:border-slate-700 dark:bg-slate-800"
                    title={t(lang, 'fuelPriceLabel')}
                  />
                  <span className="text-slate-500">{cur}/L</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Main 2-column grid */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* LEFT: Product Catalog */}
          <section className="space-y-4 xl:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 dark:border-slate-800 dark:bg-slate-900">
              {/* Browse mode toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setBrowseMode('universal')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                      browseMode === 'universal'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" /> {t(lang, 'browseUniversal')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrowseMode('store')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                      browseMode === 'store'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" /> {t(lang, 'browseByStore')}
                  </button>
                </div>

                {browseMode === 'store' && (
                  <select
                    value={selectedChainFilter}
                    onChange={(e) => setSelectedChainFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                  >
                    {cityChains.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Search input */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(lang, 'searchProductPlaceholder')}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-4 text-sm focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {/* Visual Category chips */}
              <div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">
                {PRODUCT_CATEGORIES.map((cat) => {
                  const label = lang === 'ru' ? cat.ru : lang === 'en' ? cat.en : cat.ro;
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span>{cat.emoji}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Product Grid */}
            {loadingCatalog ? (
              <div className="py-12 text-center text-sm text-slate-500">Se încarcă produsele...</div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700">
                {t(lang, 'noProductsFound')}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredProducts.map((product) => {
                  const prodOffers = offersByProduct.get(product.id) || [];
                  const displayOffers =
                    browseMode === 'store'
                      ? prodOffers.filter((o) => o.chainId === selectedChainFilter)
                      : prodOffers;

                  // Find lowest unit offer for preview badge
                  const sortedOffers = displayOffers
                    .map((o) => ({ o, eff: getOfferEffectiveUnit(o, ownedCardsSet) }))
                    .sort((a, b) => a.eff.unitPrice - b.eff.unitPrice);
                  const best = sortedOffers[0];
                  const bestChain = best ? getChainById(best.o.chainId) : null;
                  const hasPromo = prodOffers.some((o) => o.minPromoQty >= 2 && o.promoTotalPrice > 0);
                  const qtyInCart = getCartQty(product.id);

                  return (
                    <div
                      key={product.id}
                      className={`flex flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-xs transition dark:bg-slate-900 ${
                        qtyInCart > 0
                          ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl shadow-inner"
                          style={{ backgroundColor: `${product.accent || '#059669'}18` }}
                        >
                          {product.emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold leading-snug">
                            {getProductName(product, lang)}
                          </h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{product.unit}</span>
                            {product.brand && <span>· {product.brand}</span>}
                          </div>
                          {best && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                                {best.o.priceType === 'approx' ? '~' : ''}
                                {best.eff.unitPrice.toFixed(2)} {cur}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  best.o.priceType === 'fixed'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                                }`}
                              >
                                {best.o.priceType === 'fixed'
                                  ? t(lang, 'priceFixed')
                                  : t(lang, 'priceApprox')}
                              </span>
                              {bestChain && (
                                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  {bestChain.name}
                                </span>
                              )}
                            </div>
                          )}
                          {hasPromo && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 dark:bg-violet-900/40 dark:text-violet-200">
                              <Tag className="h-3 w-3" />
                              {t(lang, 'promoAvailable')}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setProposeTarget(product)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-600 dark:text-slate-400"
                        >
                          <Edit3 className="h-3 w-3" />
                          {t(lang, 'proposePrice')}
                        </button>

                        {qtyInCart === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, 1)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t(lang, 'addToCart')}
                          </button>
                        ) : (
                          <div className="flex items-center gap-1 rounded-xl bg-emerald-50 p-0.5 dark:bg-emerald-950/60">
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, -1)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-xs hover:bg-emerald-100 dark:bg-slate-800 dark:text-emerald-300"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[24px] text-center text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, 1)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* RIGHT: Basket, Optimization Receipts & Google Maps */}
          <section className="space-y-4 xl:col-span-5">
            <div className="sticky top-20 space-y-4">
              {/* Basket summary header */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-extrabold">
                    <ShoppingCart className="h-5 w-5 text-emerald-600" />
                    {t(lang, 'basketTitle')}
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                      {totalCartItems}
                    </span>
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {cart.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleShareCart()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold hover:border-emerald-500 dark:border-slate-700"
                          title={t(lang, 'shareBtn')}
                        >
                          <Share2 className="h-3.5 w-3.5 text-sky-600" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCart([]);
                            setInStoreChecked({});
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {cart.length === 0 ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t(lang, 'basketEmpty')}
                    </p>
                    <button
                      type="button"
                      onClick={handleLoadDemoBasket}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {t(lang, 'loadDemoBasket')}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    {/* Optimization strategy selector */}
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                      {(
                        [
                          { id: 'optimal', label: t(lang, 'optOptimal') },
                          { id: 'nearest', label: t(lang, 'optNearest') },
                          { id: 'cheapest', label: t(lang, 'optCheapest') },
                        ] as { id: OptimizeMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOptimizeMode(opt.id)}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                            optimizeMode === opt.id
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {optimization && activePlan && (
                      <>
                        {/* Comparison explanation banner */}
                        {optimization.comparisonNote && (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                            <span className="font-bold">{t(lang, 'whyChosenPrefix')} </span>
                            {optimization.comparisonNote}
                          </div>
                        )}

                        {/* Two Receipts Toggle: Standard vs Recommended */}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveReceiptTab('standard')}
                            className={`rounded-xl border-2 p-2.5 text-left transition ${
                              activeReceiptTab === 'standard'
                                ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30'
                                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/50'
                            }`}
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                              {t(lang, 'receiptStandard')}
                            </div>
                            <div className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                              {optimization.standard.realTotal.toFixed(2)} {cur}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {optimization.standard.goodsTotal.toFixed(2)} + {optimization.standard.fuelCost.toFixed(2)} ⛽
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveReceiptTab('recommended')}
                            className={`relative rounded-xl border-2 p-2.5 text-left transition ${
                              activeReceiptTab === 'recommended'
                                ? 'border-violet-600 bg-violet-50/60 dark:bg-violet-950/30'
                                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/50'
                            }`}
                          >
                            {optimization.hasRecommendedDiff && (
                              <span className="absolute -top-2 right-2 rounded-full bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                PROMO
                              </span>
                            )}
                            <div className="text-[11px] font-bold uppercase tracking-wide text-violet-600 dark:text-violet-400">
                              {t(lang, 'receiptRecommended')}
                            </div>
                            <div className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                              {optimization.recommended.realTotal.toFixed(2)} {cur}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {optimization.recommended.goodsTotal.toFixed(2)} + {optimization.recommended.fuelCost.toFixed(2)} ⛽
                            </div>
                          </button>
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {activeReceiptTab === 'recommended'
                            ? t(lang, 'receiptRecommendedDesc')
                            : t(lang, 'receiptStandardDesc')}
                        </p>

                        {/* Totals breakdown */}
                        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60">
                          <div>
                            <div className="text-[10px] text-slate-500">{t(lang, 'goodsSubtotal')}</div>
                            <div className="text-xs font-extrabold">
                              {activePlan.goodsTotal.toFixed(2)} {cur}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500">
                              {t(lang, 'distanceLabel')} ({activePlan.isRealRoute ? '🛣' : '~'})
                            </div>
                            <div className="text-xs font-extrabold">
                              {activePlan.distanceKm.toFixed(1)} {t(lang, 'kmUnit')} · {activePlan.durationMinutes} {t(lang, 'minUnit')}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500">{t(lang, 'fuelCostLabel')}</div>
                            <div className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                              {activePlan.fuelCost.toFixed(2)} {cur}
                            </div>
                          </div>
                        </div>

                        {/* In-store checklist mode & Quick QR */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setInStoreMode((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                              inStoreMode
                                ? 'bg-slate-900 text-white dark:bg-emerald-600'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            {t(lang, 'inStoreMode')}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleSaveToHistory}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:border-emerald-500 dark:border-slate-700"
                            >
                              <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600" />
                              {t(lang, 'saveHistoryBtn')}
                            </button>
                          </div>
                        </div>

                        {/* Stops list (single round-trip order) */}
                        <div className="space-y-2.5">
                          {activePlan.stops.map((stop, sIdx) => {
                            const chain = getChainById(stop.branch.chainId);
                            const hasQrImg = Boolean(cardImages[stop.branch.chainId]);
                            return (
                              <div
                                key={stop.branch.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-700 dark:bg-slate-800/40"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2">
                                    <span
                                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                                      style={{ backgroundColor: chain.color }}
                                    >
                                      {sIdx + 1}
                                    </span>
                                    <div>
                                      <div className="text-xs font-extrabold">{stop.branch.name}</div>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                        {stop.branch.address}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end gap-1">
                                    <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                                      {stop.subtotal.toFixed(2)} {cur}
                                    </span>
                                    {hasQrImg && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setQrViewerChainId(stop.branch.chainId);
                                          setShowCardsModal(true);
                                        }}
                                        className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-emerald-600"
                                      >
                                        QR Card
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-2 space-y-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                                  {stop.items.map((item) => {
                                    const checkKey = `${stop.branch.id}:${item.product.id}`;
                                    const isChecked = Boolean(inStoreChecked[checkKey]);
                                    return (
                                      <div
                                        key={item.product.id}
                                        className={`flex items-start justify-between gap-2 text-xs ${
                                          isChecked ? 'opacity-50 line-through' : ''
                                        }`}
                                      >
                                        <div className="flex items-start gap-2 min-w-0">
                                          {inStoreMode && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setInStoreChecked((prev) => ({
                                                  ...prev,
                                                  [checkKey]: !prev[checkKey],
                                                }))
                                              }
                                              className="mt-0.5 text-emerald-600"
                                            >
                                              {isChecked ? (
                                                <CheckSquare className="h-4 w-4" />
                                              ) : (
                                                <Square className="h-4 w-4" />
                                              )}
                                            </button>
                                          )}
                                          <div className="min-w-0">
                                            <span className="font-semibold">
                                              {item.product.emoji} {getProductName(item.product, lang)}
                                            </span>{' '}
                                            <span className="font-bold text-slate-600 dark:text-slate-300">
                                              ×{item.chosenQty}
                                            </span>
                                            {item.autoUpgraded && (
                                              <div className="mt-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                                {item.autoUpgradeReason === 'same_total_more_qty'
                                                  ? t(lang, 'autoTieBadge', { qty: item.chosenQty })
                                                  : t(lang, 'autoQtyBadge', { qty: item.chosenQty })}
                                              </div>
                                            )}
                                            {item.isRecommendedUpgrade && (
                                              <div className="mt-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                                {item.recommendedAltStore
                                                  ? t(lang, 'recAltStoreBadge', {
                                                      store: item.recommendedAltStore,
                                                      qty: item.chosenQty,
                                                      total: item.totalPrice.toFixed(2),
                                                      unit: `${item.effectiveUnitPrice.toFixed(2)} ${cur}`,
                                                    })
                                                  : t(lang, 'recUpgradeBadge', {
                                                      qty: item.chosenQty,
                                                      extra: (item.extraCostVsStandard || 0).toFixed(2),
                                                      unitSave: (item.unitSavingVsStandard || 0).toFixed(2),
                                                    })}
                                              </div>
                                            )}
                                            {item.missingCardWarning && (
                                              <div className="mt-0.5 text-[10px] text-amber-600">
                                                {t(lang, 'missingCardNote', { card: chain.name })}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                          <div className="font-bold">
                                            {item.offer.priceType === 'approx' ? '~' : ''}
                                            {item.totalPrice.toFixed(2)} {cur}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            {item.effectiveUnitPrice.toFixed(2)}/{t(lang, 'qtyLabel')}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {activePlan.unavailableProducts.length > 0 && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                            <div className="font-bold">{t(lang, 'unavailableTitle')}</div>
                            <div className="mt-1">
                              {activePlan.unavailableProducts
                                .map((p) => `${p.emoji} ${getProductName(p, lang)}`)
                                .join(', ')}
                            </div>
                          </div>
                        )}

                        {/* Alternatives comparison table */}
                        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            {t(lang, 'alternativesTitle')}
                          </div>
                          <div className="space-y-1 text-[11px]">
                            {optimization.alternatives.map((alt, i) => (
                              <div key={i} className="flex items-center justify-between">
                                <span className="font-semibold">
                                  {alt.label}{' '}
                                  <span className="text-slate-400">
                                    ({alt.storesCount} {alt.storesCount === 1 ? t(lang, 'stopShort') : t(lang, 'stopsShort')} · {alt.distanceKm.toFixed(1)} {t(lang, 'kmUnit')})
                                  </span>
                                </span>
                                <span className="font-bold">
                                  {alt.realTotal.toFixed(2)} {cur}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Open in Google Maps button */}
                        <a
                          href={activePlan.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Navigation className="h-4 w-4" />
                          {t(lang, 'openInGoogleMaps')}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Interactive Google Map */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {t(lang, 'routeMapTitle')}
                  </h3>
                  <span className="text-[10px] text-slate-400">{t(lang, 'clickMapHint')}</span>
                </div>
                <RouteMap
                  center={cityCenter}
                  startLocation={startLocation}
                  stops={activePlan?.stops || []}
                  allOpenBranches={openBranches}
                  encodedPolyline={activePlan?.encodedPolyline}
                  onSelectStartLocation={(pos) =>
                    setPrefs((p) => ({
                      ...p,
                      startLocation: pos,
                      startAddress: `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`,
                    }))
                  }
                  routeError={
                    realRouteInfo?.key === routeKey ? realRouteInfo?.error || null : null
                  }
                  height="360px"
                />
                <p className="text-[10px] text-slate-400">{t(lang, 'mapAttributionNote')}</p>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Modals */}
      {!prefs.onboardingDone && (
        <OnboardingModal
          lang={lang}
          city={prefs.city}
          ownedCards={prefs.ownedCards}
          onSelectCity={(city) =>
            setPrefs((prev) => ({ ...prev, city, startLocation: null, startAddress: '' }))
          }
          onToggleCard={toggleOwnedCard}
          onStart={() => setPrefs((prev) => ({ ...prev, onboardingDone: true }))}
        />
      )}

      {showCardsModal && (
        <CardsModal
          lang={lang}
          ownedCards={prefs.ownedCards}
          cardImages={cardImages}
          onToggleCard={toggleOwnedCard}
          onCardImagesChange={setCardImages}
          onClose={() => {
            setShowCardsModal(false);
            setQrViewerChainId(null);
          }}
          initialViewChainId={qrViewerChainId}
        />
      )}

      {showHistoryModal && (
        <HistoryModal
          lang={lang}
          entries={history}
          onDelete={(id) => setHistory((prev) => prev.filter((e) => e.id !== id))}
          onClose={() => setShowHistoryModal(false)}
        />
      )}

      {proposeTarget && (
        <ProposePriceModal
          lang={lang}
          city={prefs.city}
          user={user}
          product={proposeTarget}
          offers={offersByProduct.get(proposeTarget.id) || []}
          defaultChainId={browseMode === 'store' ? selectedChainFilter : undefined}
          onSubmitted={() => showToast(t(lang, 'proposalSubmitted'))}
          onClose={() => setProposeTarget(null)}
        />
      )}

      {showAdminModal && (
        <AdminModal
          lang={lang}
          city={prefs.city}
          products={products}
          onCatalogUpdated={(idToken) => void fetchCatalog(true, idToken)}
          onClose={() => setShowAdminModal(false)}
        />
      )}
    </div>
  );
}
