import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  ShoppingBag,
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
  Tag,
  PencilLine,
  Store,
  Layers,
  LocateFixed,
  BookmarkCheck,
  AlertCircle,
  ExternalLink,
  Fuel,
  Route,
  Sparkles,
  Loader2,
  QrCode,
  Check,
  Map as MapIcon,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { PRODUCT_CATEGORIES, STORE_CHAINS, getChainById } from './data/chains.js';
import { getProductName, t } from './i18n/translations';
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
import { StoreBadge } from './components/ui/StoreBadge';
import { ProductThumb } from './components/ui/ProductThumb';
import { CategoryIcon } from './components/ui/CategoryIcon';
import type {
  BrowseMode,
  CartItem,
  CatalogOffer,
  CatalogProduct,
  CityId,
  Language,
  LatLng,
  LiveDealItem,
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

  // Live API deals state (METRO, Bonus, Mooldo flyers)
  const [liveQuery, setLiveQuery] = useState('lapte');
  const [liveResults, setLiveResults] = useState<LiveDealItem[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);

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
  const [visibleCount, setVisibleCount] = useState(36);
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
  const [loadingRoute, setLoadingRoute] = useState(false);

  // Navigation tabs (zero-scroll access to receipt & map)
  const [mobileSection, setMobileSection] = useState<'catalog' | 'panel'>('catalog');
  const [rightPanelTab, setRightPanelTab] = useState<'receipt' | 'map'>('receipt');
  const openMapView = () => {
    setMobileSection('panel');
    setRightPanelTab('map');
  };
  const openReceiptView = () => {
    setMobileSection('panel');
    setRightPanelTab('receipt');
  };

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

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    void getAllCardImages().then(setCardImages);
  }, []);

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

  // Live deals query (debounced, only active when "Live deals" tab is opened)
  useEffect(() => {
    if (browseMode !== 'live') return;
    const q = liveQuery.trim();
    if (q.length < 2) {
      setLiveResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingLive(true);
      try {
        const resp = await fetch(
          `/api/live-deals?q=${encodeURIComponent(q)}&city=${prefs.city}&lang=${lang}`
        );
        const data = await resp.json().catch(() => ({}));
        if (!cancelled) {
          setLiveResults(Array.isArray(data.results) ? data.results : []);
        }
      } catch {
        if (!cancelled) setLiveResults([]);
      } finally {
        if (!cancelled) setLoadingLive(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [browseMode, liveQuery, prefs.city, lang]);

  // Fetch live stores for current city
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

  // Debounced Google Places Autocomplete for start address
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
        // Silent
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [addrQuery, prefs.city]);

  const handleSelectAddressSuggestion = async (placeId: string, label: string) => {
    setAddrSuggestions([]);
    setAddrQuery(label);
    try {
      const token = sessionTokenRef.current || '';
      const resp = await fetch(
        `/api/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(token)}`
      );
      sessionTokenRef.current = null;
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.location) return;
      setPrefs((prev) => ({
        ...prev,
        startLocation: { lat: data.location.latitude, lng: data.location.longitude },
        startAddress: data.formattedAddress || label,
      }));
    } catch {
      // Silent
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

  useEffect(() => {
    setVisibleCount(36);
  }, [selectedCategory, selectedChainFilter, browseMode, searchQuery, prefs.city]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;
    for (const p of products) {
      if (browseMode === 'store') {
        const prodOffers = offersByProduct.get(p.id) || [];
        if (!prodOffers.some((o) => o.chainId === selectedChainFilter)) continue;
      }
      counts[p.category] = (counts[p.category] || 0) + 1;
      total++;
    }
    counts.all = total;
    return counts;
  }, [products, browseMode, selectedChainFilter, offersByProduct]);

  const filteredProducts = useMemo(() => {
    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const tokens = norm(searchQuery.trim()).split(/\s+/).filter(Boolean);
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (browseMode === 'store') {
        const prodOffers = offersByProduct.get(p.id) || [];
        if (!prodOffers.some((o) => o.chainId === selectedChainFilter)) return false;
      }
      if (tokens.length === 0) return true;
      const hay = norm(`${p.nameRo} ${p.nameRu} ${p.nameEn} ${p.brand || ''} ${p.searchKeywords || ''}`);
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [products, selectedCategory, browseMode, selectedChainFilter, offersByProduct, searchQuery]);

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
    const stopKey = `${prefs.transportMode}:${startLocation.lat.toFixed(4)},${startLocation.lng.toFixed(4)}:${base.stops.map((s) => `${s.branch.id}@${s.branch.position.lat.toFixed(4)},${s.branch.position.lng.toFixed(4)}`).join('|')}`;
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

  const routeKey = useMemo(() => {
    if (!optimization) return '';
    const base =
      activeReceiptTab === 'recommended' ? optimization.recommended : optimization.standard;
    if (base.stops.length === 0) return '';
    return `${prefs.transportMode}:${startLocation.lat.toFixed(4)},${startLocation.lng.toFixed(4)}:${base.stops.map((s) => `${s.branch.id}@${s.branch.position.lat.toFixed(4)},${s.branch.position.lng.toFixed(4)}`).join('|')}`;
  }, [optimization, activeReceiptTab, prefs.transportMode, startLocation.lat, startLocation.lng]);

  useEffect(() => {
    if (!routeKey || !optimization) {
      setLoadingRoute(false);
      return;
    }
    if (realRouteInfo?.key === routeKey) return;
    const base =
      activeReceiptTab === 'recommended' ? optimization.recommended : optimization.standard;
    if (base.stops.length === 0) return;

    let cancelled = false;
    setLoadingRoute(true);
    const timer = setTimeout(async () => {
      try {
        const resp = await fetch('/api/routes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin: startLocation,
            destination: startLocation,
            intermediates: base.stops.map((s) => s.branch.position),
            travelMode: prefs.transportMode === 'walk' ? 'WALK' : 'DRIVE',
            optimizeWaypointOrder: base.stops.length > 1,
          }),
        });
        const data = await resp.json().catch(() => null);
        if (cancelled) return;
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
        if (cancelled) return;
        setRealRouteInfo({
          key: routeKey,
          distanceKm: 0,
          durationMinutes: 0,
          error: 'Failed to reach routing service.',
        });
      } finally {
        if (!cancelled) setLoadingRoute(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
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
    showToast('Exemplu încărcat: compară Bon Standard cu Bon Recomandat.');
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
      return `- ${p ? getProductName(p, lang) : ci.productId} x${ci.qty}`;
    });
    const text = `${t(lang, 'appName')} (${prefs.city === 'chisinau' ? t(lang, 'cityChisinau') : t(lang, 'cityBalti')}):\n${lines.join('\n')}\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: t(lang, 'appName'), text, url });
        return;
      }
    } catch {
      // Fallback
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
  const fuelPerKm = ((prefs.consumptionLPer100Km * prefs.fuelPricePerL) / 100).toFixed(2);

  return (
    <div className="min-h-screen bg-[#f6f7f6] text-slate-900 transition-colors dark:bg-[#0b0e0d] dark:text-slate-100">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl dark:bg-emerald-600"
        >
          <Check className="h-3.5 w-3.5" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#101513]/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs dark:bg-emerald-600">
              <ShoppingBag className="h-4.5 w-4.5" strokeWidth={2} />
            </div>
            <div>
              <h1 className="font-display text-base font-bold leading-none tracking-tight">
                {t(lang, 'appName')}
              </h1>
              <p className="mt-1 hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {t(lang, 'appSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* City switcher */}
            <div className="flex rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900">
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
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    prefs.city === cid
                      ? 'bg-white text-emerald-800 shadow-xs dark:bg-emerald-600 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {cid === 'balti' ? t(lang, 'cityBalti') : t(lang, 'cityChisinau')}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openMapView}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                rightPanelTab === 'map'
                  ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span>{t(lang, 'mapBtn')}</span>
              {activePlan && activePlan.stops.length > 0 && (
                <span
                  className={`rounded px-1.5 text-[10px] font-bold tabular-nums ${
                    rightPanelTab === 'map'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                  }`}
                >
                  {activePlan.stops.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setQrViewerChainId(null);
                setShowCardsModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700"
            >
              <CreditCard className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" strokeWidth={1.75} />
              <span className="hidden md:inline">{t(lang, 'cardsBtn')}</span>
              <span className="rounded bg-slate-100 px-1.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {prefs.ownedCards.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <History className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" strokeWidth={1.75} />
              <span className="hidden md:inline">{t(lang, 'historyBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdminModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" strokeWidth={1.75} />
              <span className="hidden lg:inline">{t(lang, 'adminBtn')}</span>
            </button>

            <div className="flex rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(['ro', 'ru', 'en'] as Language[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setPrefs((prev) => ({ ...prev, lang: l }))}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold uppercase transition ${
                    lang === l
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setPrefs((prev) => ({
                  ...prev,
                  theme: prev.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-300"
              aria-label={prefs.theme === 'dark' ? t(lang, 'lightLabel') : t(lang, 'darkLabel')}
            >
              {prefs.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Sticky quick switcher for mobile & tablet (zero-scroll access to receipt and map) */}
      <div className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 px-4 py-2 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-[#101513]/95">
        <div className="mx-auto grid max-w-7xl grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMobileSection('catalog')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
              mobileSection === 'catalog'
                ? 'bg-white text-emerald-800 shadow-xs dark:bg-emerald-600 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t(lang, 'catalogTabBtn')}</span>
          </button>
          <button
            type="button"
            onClick={openReceiptView}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
              mobileSection === 'panel' && rightPanelTab === 'receipt'
                ? 'bg-white text-emerald-800 shadow-xs dark:bg-emerald-600 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span className="truncate">{t(lang, 'basketTitle')}</span>
            {totalCartItems > 0 && (
              <span
                className={`rounded px-1 text-[10px] font-bold tabular-nums ${
                  mobileSection === 'panel' && rightPanelTab === 'receipt'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-white/20 dark:text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {totalCartItems}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={openMapView}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
              mobileSection === 'panel' && rightPanelTab === 'map'
                ? 'bg-white text-emerald-800 shadow-xs dark:bg-emerald-600 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>{t(lang, 'mapBtn')}</span>
            <span
              className={`rounded px-1 text-[10px] font-bold tabular-nums ${
                mobileSection === 'panel' && rightPanelTab === 'map'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-white/20 dark:text-white'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {activePlan ? activePlan.stops.length : openBranches.length}
            </span>
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5">
        {/* Compact Context Toolbar */}
        <section className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:grid-cols-12 dark:border-slate-800 dark:bg-[#131816]">
          <div className="relative space-y-1.5 lg:col-span-5">
            <label className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" strokeWidth={1.75} />
                {t(lang, 'yourLocation')}
              </span>
              <span className="font-medium normal-case tracking-normal text-emerald-700 dark:text-emerald-400 tabular-nums">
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-emerald-500 dark:focus:bg-slate-950"
                />
                {addrSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#131816]">
                    {addrSuggestions.map((s) => (
                      <button
                        key={s.placeId}
                        type="button"
                        onClick={() => void handleSelectAddressSuggestion(s.placeId, s.text)}
                        className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs transition hover:bg-emerald-50 dark:border-slate-800 dark:hover:bg-slate-800"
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
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {gpsBusy ? t(lang, 'gpsLoading') : t(lang, 'useGps')}
              </button>
            </div>
            {gpsError && <p className="text-[11px] text-rose-600">{gpsError}</p>}
            {storesWarning && (
              <div role="alert" className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{storesWarning}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5 lg:col-span-3">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />
              {t(lang, 'shoppingTime')}
            </label>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setTimeMode('now')}
                className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  timeMode === 'now'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {t(lang, 'timeNow')}
              </button>
              <button
                type="button"
                onClick={() => setTimeMode('custom')}
                className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  timeMode === 'custom'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            )}
          </div>

          <div className="space-y-1.5 lg:col-span-4">
            <label className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Fuel className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />
                {t(lang, 'transportLabel')}
              </span>
              {prefs.transportMode === 'car' && (
                <span className="font-semibold normal-case tracking-normal text-amber-700 dark:text-amber-400 tabular-nums">
                  {fuelPerKm} {cur}/{t(lang, 'kmUnit')}
                </span>
              )}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, transportMode: 'car' }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    prefs.transportMode === 'walk'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500'
                  }`}
                >
                  <Footprints className="h-3.5 w-3.5" /> {t(lang, 'modeWalk')}
                </button>
              </div>
              {prefs.transportMode === 'car' && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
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
                    className="w-13 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    title={t(lang, 'consumptionLabel')}
                  />
                  <span>L/100</span>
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
                    className="w-13 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    title={t(lang, 'fuelPriceLabel')}
                  />
                  <span>{cur}/L</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Main 2-column Workspace */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT: Catalog / Store / Live Deals */}
          <section
            className={`${mobileSection === 'catalog' ? 'block' : 'hidden'} space-y-4 lg:col-span-7 lg:block`}
          >
            <Tabs.Root
              value={browseMode}
              onValueChange={(v) => setBrowseMode(v as BrowseMode)}
              className="space-y-4"
            >
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3 dark:border-slate-800 dark:bg-[#131816]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Tabs.List className="inline-flex rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900">
                    <Tabs.Trigger
                      value="universal"
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-xs dark:text-slate-400 dark:data-[state=active]:bg-emerald-600 dark:data-[state=active]:text-white"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      {t(lang, 'browseUniversal')}
                    </Tabs.Trigger>
                    <Tabs.Trigger
                      value="store"
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-xs dark:text-slate-400 dark:data-[state=active]:bg-emerald-600 dark:data-[state=active]:text-white"
                    >
                      <Store className="h-3.5 w-3.5" />
                      {t(lang, 'browseByStore')}
                    </Tabs.Trigger>
                    <Tabs.Trigger
                      value="live"
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-xs dark:text-slate-400 dark:data-[state=active]:bg-emerald-600 dark:data-[state=active]:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {t(lang, 'browseLive')}
                    </Tabs.Trigger>
                  </Tabs.List>

                  {browseMode === 'store' && (
                    <div className="flex items-center gap-2">
                      <StoreBadge chainId={selectedChainFilter} size="sm" showName={false} />
                      <select
                        value={selectedChainFilter}
                        onChange={(e) => setSelectedChainFilter(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {cityChains.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {browseMode === 'live' ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={liveQuery}
                        onChange={(e) => setLiveQuery(e.target.value)}
                        placeholder={t(lang, 'liveSearchPlaceholder')}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-emerald-500 dark:focus:bg-slate-950"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t(lang, 'liveHint')}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t(lang, 'searchProductPlaceholder')}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-emerald-500 dark:focus:bg-slate-950"
                      />
                    </div>

                    <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1">
                      {PRODUCT_CATEGORIES.map((cat) => {
                        const label = lang === 'ru' ? cat.ru : lang === 'en' ? cat.en : cat.ro;
                        const active = selectedCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setSelectedCategory(cat.id)}
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                              active
                                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-600 dark:bg-emerald-600'
                                : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <CategoryIcon categoryId={cat.id} className="h-3.5 w-3.5" />
                            <span>{label}</span>
                            <span
                              className={`ml-0.5 rounded px-1 text-[10px] tabular-nums ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {categoryCounts[cat.id] || 0}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Live deals results */}
              <Tabs.Content value="live" className="focus:outline-none">
                {loadingLive ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t(lang, 'liveLoading')}</span>
                  </div>
                ) : liveQuery.trim().length < 2 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131816]">
                    {t(lang, 'liveEmpty')}
                  </div>
                ) : liveResults.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131816]">
                    {t(lang, 'liveNoResults')}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {liveResults.map((item) => (
                      <article
                        key={item.id}
                        className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-3 transition hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#131816] dark:hover:border-slate-700"
                      >
                        <div>
                          <ProductThumb src={item.imageUrl} alt={item.title} size="card" />
                          <div className="mt-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                              <span className="truncate">{item.brand || item.source}</span>
                              {item.unit && <span className="shrink-0">{item.unit}</span>}
                            </div>
                            <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-800 dark:text-slate-100">
                              {item.title}
                            </h3>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          <div className="flex items-baseline justify-between gap-1 tabular-nums">
                            {item.priceMdl > 0 ? (
                              <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                                {item.priceMdl.toFixed(2)} {cur}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                            {item.oldPriceMdl && (
                              <span className="text-[11px] text-slate-400 line-through">
                                {item.oldPriceMdl.toFixed(2)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1.5">
                            {item.chainId ? (
                              <StoreBadge chainId={item.chainId} size="xs" className="text-[11px]" />
                            ) : (
                              <span className="truncate text-[11px] font-medium text-slate-500">
                                {item.shopTitle}
                              </span>
                            )}
                            {item.dealUrl && (
                              <a
                                href={item.dealUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 transition hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-300"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </Tabs.Content>

              {/* Catalog / By Store grid */}
              {(['universal', 'store'] as const).map((tabVal) => (
                <Tabs.Content key={tabVal} value={tabVal} className="focus:outline-none">
                  {loadingCatalog ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Se încarcă catalogul...</span>
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131816]">
                      <p>{t(lang, 'noProductsFound')}</p>
                      {searchQuery.trim().length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setLiveQuery(searchQuery.trim());
                            setBrowseMode('live');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{t(lang, 'searchLiveFallback', { q: searchQuery.trim() })}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">
                          {t(lang, 'showingOf', {
                            shown: Math.min(visibleCount, filteredProducts.length),
                            total: filteredProducts.length,
                          })}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {filteredProducts.slice(0, visibleCount).map((product) => {
                        const prodOffers = offersByProduct.get(product.id) || [];
                        const displayOffers =
                          browseMode === 'store'
                            ? prodOffers.filter((o) => o.chainId === selectedChainFilter)
                            : prodOffers;

                        const sortedOffers = displayOffers
                          .map((o) => ({ o, eff: getOfferEffectiveUnit(o, ownedCardsSet) }))
                          .sort((a, b) => a.eff.unitPrice - b.eff.unitPrice);
                        const best = sortedOffers[0];
                        const hasPromo = prodOffers.some(
                          (o) => o.minPromoQty >= 2 && o.promoTotalPrice > 0
                        );
                        const qtyInCart = getCartQty(product.id);

                        return (
                          <article
                            key={product.id}
                            className={`group flex flex-col justify-between rounded-2xl border bg-white p-3 transition dark:bg-[#131816] ${
                              qtyInCart > 0
                                ? 'border-emerald-600 shadow-sm dark:border-emerald-500'
                                : 'border-slate-200/90 hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:hover:border-slate-700'
                            }`}
                          >
                            <div>
                              <div className="relative">
                                <ProductThumb
                                  src={product.imageUrl}
                                  productId={product.id}
                                  alt={getProductName(product, lang)}
                                  size="card"
                                />
                                {hasPromo && (
                                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                                    <Tag className="h-2.5 w-2.5" />
                                    {t(lang, 'promoAvailable')}
                                  </span>
                                )}
                                {best && (
                                  <span
                                    className={`absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                      best.o.priceType === 'fixed'
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                                    }`}
                                  >
                                    {best.o.priceType === 'fixed'
                                      ? t(lang, 'priceFixed')
                                      : t(lang, 'priceApprox')}
                                  </span>
                                )}
                              </div>

                              <div className="mt-2.5 space-y-1">
                                <div className="flex items-center justify-between gap-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                                  <span className="truncate">{product.brand || 'Moldova'}</span>
                                  <span className="shrink-0 tabular-nums">{product.unit}</span>
                                </div>
                                <h3 className="line-clamp-2 min-h-[2rem] text-xs font-semibold leading-snug text-slate-800 dark:text-slate-100">
                                  {getProductName(product, lang)}
                                </h3>
                              </div>
                            </div>

                            <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                              {best && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                    {best.o.priceType === 'approx' ? '~' : ''}
                                    {best.eff.unitPrice.toFixed(2)} {cur}
                                  </span>
                                  <StoreBadge
                                    chainId={best.o.chainId}
                                    size="xs"
                                    showName={false}
                                  />
                                </div>
                              )}

                              <div className="flex items-center justify-between gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setProposeTarget(product)}
                                  className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  title={t(lang, 'proposePrice')}
                                >
                                  <PencilLine className="h-3 w-3" />
                                </button>

                                {qtyInCart === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => updateCartQty(product.id, 1)}
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    {t(lang, 'addToCart')}
                                  </button>
                                ) : (
                                  <div className="flex flex-1 items-center justify-between rounded-lg border border-emerald-600/30 bg-emerald-50 p-0.5 dark:border-emerald-500/40 dark:bg-emerald-950/50">
                                    <button
                                      type="button"
                                      onClick={() => updateCartQty(product.id, -1)}
                                      className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-emerald-800 shadow-xs transition hover:bg-emerald-100 dark:bg-slate-900 dark:text-emerald-300"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="text-xs font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
                                      {qtyInCart}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateCartQty(product.id, 1)}
                                      className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-700 text-white transition hover:bg-emerald-800 dark:bg-emerald-600"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                      </div>
                      {filteredProducts.length > visibleCount && (
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setVisibleCount((c) => c + 36)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-500"
                          >
                            {t(lang, 'showMoreProducts', {
                              count: Math.min(36, filteredProducts.length - visibleCount),
                            })}
                          </button>
                          {filteredProducts.length - visibleCount <= 120 && (
                            <button
                              type="button"
                              onClick={() => setVisibleCount(filteredProducts.length)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-transparent px-3 py-2 text-xs font-medium text-slate-500 transition hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
                            >
                              {t(lang, 'showAllProducts')} ({filteredProducts.length})
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </Tabs.Content>
              ))}
            </Tabs.Root>
          </section>

          {/* RIGHT: Tabbed Digital Receipt & Dedicated Map */}
          <section
            className={`${mobileSection === 'panel' ? 'block' : 'hidden'} space-y-4 lg:col-span-5 lg:block`}
          >
            <div className="sticky top-20 space-y-3">
              {/* Desktop switcher (Bon digital / Hartă) */}
              <div className="hidden rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:grid lg:grid-cols-2 lg:gap-1.5 dark:border-slate-800 dark:bg-[#131816]">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('receipt')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    rightPanelTab === 'receipt'
                      ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{t(lang, 'basketTitle')}</span>
                  <span
                    className={`rounded px-1.5 text-[10px] font-bold tabular-nums ${
                      rightPanelTab === 'receipt'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {totalCartItems}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('map')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    rightPanelTab === 'map'
                      ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>{t(lang, 'routeMapTitle')}</span>
                  {activePlan && activePlan.stops.length > 0 && (
                    <span
                      className={`rounded px-1.5 text-[10px] font-bold tabular-nums ${
                        rightPanelTab === 'map'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      }`}
                    >
                      {activePlan.stops.length}
                    </span>
                  )}
                </button>
              </div>

              {rightPanelTab === 'receipt' ? (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-slate-800 dark:bg-[#131816]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-base font-bold">
                    <ShoppingBag className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" strokeWidth={2} />
                    <span>{t(lang, 'basketTitle')}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {totalCartItems}
                    </span>
                  </h2>
                  {cart.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleShareCart()}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300"
                        title={t(lang, 'shareBtn')}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCart([]);
                          setInStoreChecked({});
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/30"
                        title={t(lang, 'clearBasket')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-900/40">
                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {t(lang, 'basketEmpty')}
                    </p>
                    <button
                      type="button"
                      onClick={handleLoadDemoBasket}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                    >
                      <Route className="h-3.5 w-3.5" />
                      {t(lang, 'loadDemoBasket')}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3.5 space-y-3.5">
                    {/* Optimization strategy */}
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900">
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
                          className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                            optimizeMode === opt.id
                              ? 'bg-white text-emerald-800 shadow-xs dark:bg-emerald-600 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {optimization && activePlan && (
                      <>
                        {optimization.comparisonNote && (
                          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs leading-relaxed text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                            <span className="font-semibold">{t(lang, 'whyChosenPrefix')} </span>
                            {optimization.comparisonNote}
                          </div>
                        )}

                        {/* Two Receipts (Radix Tabs, Emerald vs Amber) */}
                        <Tabs.Root
                          value={activeReceiptTab}
                          onValueChange={(v) =>
                            setActiveReceiptTab(v as 'standard' | 'recommended')
                          }
                        >
                          <Tabs.List className="grid grid-cols-2 gap-2">
                            <Tabs.Trigger
                              value="standard"
                              className="rounded-xl border border-slate-200 bg-white p-3 text-left transition data-[state=active]:border-emerald-600 data-[state=active]:bg-emerald-50/50 dark:border-slate-800 dark:bg-slate-900/50 dark:data-[state=active]:border-emerald-500 dark:data-[state=active]:bg-emerald-950/30"
                            >
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                {t(lang, 'receiptStandard')}
                              </div>
                              <div className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                                {optimization.standard.realTotal.toFixed(2)} {cur}
                              </div>
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-500">
                                <span>{optimization.standard.goodsTotal.toFixed(2)}</span>
                                <span>+</span>
                                <Fuel className="h-3 w-3" />
                                <span>{optimization.standard.fuelCost.toFixed(2)}</span>
                              </div>
                            </Tabs.Trigger>

                            <Tabs.Trigger
                              value="recommended"
                              className="relative rounded-xl border border-slate-200 bg-white p-3 text-left transition data-[state=active]:border-amber-600 data-[state=active]:bg-amber-50/60 dark:border-slate-800 dark:bg-slate-900/50 dark:data-[state=active]:border-amber-500 dark:data-[state=active]:bg-amber-950/25"
                            >
                              {optimization.hasRecommendedDiff && (
                                <span className="absolute right-2.5 top-2.5 rounded bg-amber-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                                  Promo
                                </span>
                              )}
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                {t(lang, 'receiptRecommended')}
                              </div>
                              <div className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                                {optimization.recommended.realTotal.toFixed(2)} {cur}
                              </div>
                              <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-500">
                                <span>{optimization.recommended.goodsTotal.toFixed(2)}</span>
                                <span>+</span>
                                <Fuel className="h-3 w-3" />
                                <span>{optimization.recommended.fuelCost.toFixed(2)}</span>
                              </div>
                            </Tabs.Trigger>
                          </Tabs.List>
                        </Tabs.Root>

                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {activeReceiptTab === 'recommended'
                            ? t(lang, 'receiptRecommendedDesc')
                            : t(lang, 'receiptStandardDesc')}
                        </p>

                        {/* 3-stat bar */}
                        <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 text-center dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
                          <div className="px-2">
                            <div className="text-[10px] uppercase tracking-wide text-slate-500">
                              {t(lang, 'goodsSubtotal')}
                            </div>
                            <div className="mt-0.5 text-xs font-bold tabular-nums">
                              {activePlan.goodsTotal.toFixed(2)} {cur}
                            </div>
                          </div>
                          <div className="px-2">
                            <div className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-slate-500">
                              <Route className="h-3 w-3" />
                              <span>{activePlan.isRealRoute ? t(lang, 'realRouteBadge') : t(lang, 'estimatedBadge')}</span>
                            </div>
                            <div className="mt-0.5 text-xs font-bold tabular-nums">
                              {activePlan.distanceKm.toFixed(1)} {t(lang, 'kmUnit')} · {activePlan.durationMinutes} {t(lang, 'minUnit')}
                            </div>
                          </div>
                          <div className="px-2">
                            <div className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-slate-500">
                              <Fuel className="h-3 w-3" />
                              <span>{t(lang, 'fuelCostLabel')}</span>
                            </div>
                            <div className="mt-0.5 text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400">
                              {activePlan.fuelCost.toFixed(2)} {cur}
                            </div>
                          </div>
                        </div>

                        {/* Actions row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setInStoreMode((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                              inStoreMode
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                            }`}
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            {t(lang, 'inStoreMode')}
                          </button>

                          <button
                            type="button"
                            onClick={openMapView}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-50/80 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300"
                          >
                            <MapIcon className="h-3.5 w-3.5" />
                            {t(lang, 'viewRouteOnMap')}
                          </button>

                          <button
                            type="button"
                            onClick={handleSaveToHistory}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <BookmarkCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                            {t(lang, 'saveHistoryBtn')}
                          </button>
                        </div>

                        {/* Stops timeline */}
                        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                          {activePlan.stops.map((stop, sIdx) => {
                            const chain = getChainById(stop.branch.chainId);
                            const hasQrImg = Boolean(cardImages[stop.branch.chainId]);
                            return (
                              <div key={stop.branch.id} className="bg-slate-50/40 p-3 dark:bg-slate-900/30">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span
                                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                                      style={{ backgroundColor: chain.color }}
                                    >
                                      {sIdx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <StoreBadge chainId={stop.branch.chainId} size="xs" className="text-xs" />
                                      <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                        {stop.branch.address}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 flex-col items-end gap-1">
                                    <span className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                      {stop.subtotal.toFixed(2)} {cur}
                                    </span>
                                    {hasQrImg && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setQrViewerChainId(stop.branch.chainId);
                                          setShowCardsModal(true);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-emerald-600"
                                      >
                                        <QrCode className="h-3 w-3" />
                                        QR
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="mt-2.5 space-y-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                                  {stop.items.map((item) => {
                                    const checkKey = `${stop.branch.id}:${item.product.id}`;
                                    const isChecked = Boolean(inStoreChecked[checkKey]);
                                    return (
                                      <div
                                        key={item.product.id}
                                        className={`flex items-center justify-between gap-2.5 text-xs ${
                                          isChecked ? 'opacity-45 line-through' : ''
                                        }`}
                                      >
                                        <div className="flex min-w-0 items-center gap-2">
                                          {inStoreMode && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setInStoreChecked((prev) => ({
                                                  ...prev,
                                                  [checkKey]: !prev[checkKey],
                                                }))
                                              }
                                              className="text-emerald-700 dark:text-emerald-400"
                                            >
                                              {isChecked ? (
                                                <CheckSquare className="h-4 w-4" />
                                              ) : (
                                                <Square className="h-4 w-4" />
                                              )}
                                            </button>
                                          )}
                                          <ProductThumb
                                            src={item.product.imageUrl}
                                            productId={item.product.id}
                                            alt={getProductName(item.product, lang)}
                                            size="xs"
                                          />
                                          <div className="min-w-0">
                                            <div className="truncate font-medium">
                                              {getProductName(item.product, lang)}{' '}
                                              <span className="font-bold text-slate-500 tabular-nums">
                                                x{item.chosenQty}
                                              </span>
                                            </div>
                                            {item.autoUpgraded && (
                                              <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                                {item.autoUpgradeReason === 'same_total_more_qty'
                                                  ? t(lang, 'autoTieBadge', { qty: item.chosenQty })
                                                  : t(lang, 'autoQtyBadge', { qty: item.chosenQty })}
                                              </div>
                                            )}
                                            {item.isRecommendedUpgrade && (
                                              <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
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
                                              <div className="text-[10px] text-amber-700 dark:text-amber-400">
                                                {t(lang, 'missingCardNote', { card: chain.name })}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                        <div className="shrink-0 text-right tabular-nums">
                                          <div className="font-semibold">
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
                          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                            <div className="font-semibold">{t(lang, 'unavailableTitle')}</div>
                            <div className="mt-1">
                              {activePlan.unavailableProducts
                                .map((p) => getProductName(p, lang))
                                .join(', ')}
                            </div>
                          </div>
                        )}

                        <div className="rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-800">
                          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {t(lang, 'alternativesTitle')}
                          </div>
                          <div className="space-y-1 text-[11px] tabular-nums">
                            {optimization.alternatives.map((alt, i) => (
                              <div key={i} className="flex items-center justify-between">
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {alt.label}{' '}
                                  <span className="text-slate-400">
                                    ({alt.storesCount}{' '}
                                    {alt.storesCount === 1
                                      ? t(lang, 'stopShort')
                                      : t(lang, 'stopsShort')}{' '}
                                    · {alt.distanceKm.toFixed(1)} {t(lang, 'kmUnit')})
                                  </span>
                                </span>
                                <span className="font-bold">
                                  {alt.realTotal.toFixed(2)} {cur}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <a
                          href={activePlan.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Navigation className="h-4 w-4" />
                          <span>{t(lang, 'openInGoogleMaps')}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </>
                    )}
                  </div>
                )}
              </div>
              ) : (
              /* Dedicated Interactive Google Map View */
              <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-slate-800 dark:bg-[#131816]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      <MapIcon className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                      {t(lang, 'routeMapTitle')}
                    </h3>
                    <p className="mt-0.5 text-[10px] text-slate-400">{t(lang, 'clickMapHint')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={openReceiptView}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    {t(lang, 'backToReceipt')}
                  </button>
                </div>

                {cart.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                    <span className="text-slate-600 dark:text-slate-400">
                      {t(lang, 'mapEmptyCartHint')}
                    </span>
                    <button
                      type="button"
                      onClick={handleLoadDemoBasket}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600"
                    >
                      <Route className="h-3.5 w-3.5" />
                      {t(lang, 'loadDemoBasket')}
                    </button>
                  </div>
                ) : (
                  optimization &&
                  activePlan && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900">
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
                            className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
                              optimizeMode === opt.id
                                ? 'bg-white text-emerald-800 shadow-xs dark:bg-emerald-600 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] tabular-nums dark:border-slate-800 dark:bg-slate-900/60">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                          <Route className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                          {activePlan.isRealRoute ? t(lang, 'realRouteBadge') : t(lang, 'estimatedBadge')}:{' '}
                          {activePlan.distanceKm.toFixed(1)} {t(lang, 'kmUnit')} · {activePlan.durationMinutes} {t(lang, 'minUnit')}
                        </span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {t(lang, 'fuelCostLabel')}: {activePlan.fuelCost.toFixed(2)} {cur}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {t(lang, 'realTotalLabel')}: {activePlan.realTotal.toFixed(2)} {cur}
                        </span>
                      </div>
                      {activePlan.stops.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activePlan.stops.map((stop, idx) => {
                            const chain = getChainById(stop.branch.chainId);
                            return (
                              <span
                                key={stop.branch.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium dark:border-slate-700 dark:bg-slate-900"
                              >
                                <span
                                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                                  style={{ backgroundColor: chain.color }}
                                >
                                  {idx + 1}
                                </span>
                                <span className="truncate">{stop.branch.name}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )
                )}

                <RouteMap
                  center={cityCenter}
                  startLocation={startLocation}
                  stops={activePlan?.stops || []}
                  allOpenBranches={openBranches}
                  encodedPolyline={activePlan?.encodedPolyline}
                  loadingRoute={loadingRoute}
                  loadingLabel={t(lang, 'routeCalculating')}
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
                  height="420px"
                />

                {activePlan && (
                  <a
                    href={activePlan.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    <Navigation className="h-4 w-4" />
                    <span>{t(lang, 'openInGoogleMaps')}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                <p className="text-[10px] text-slate-400">{t(lang, 'mapAttributionNote')}</p>
              </div>
              )}
            </div>
          </section>
        </div>
        <footer className="mt-8 border-t border-slate-200/80 pb-16 pt-4 text-center text-[11px] text-slate-400 lg:pb-4 dark:border-slate-800">
          CoșSmart MD · v4.0 · {products.length} {t(lang, 'productsCount')} cu fotografii locale
        </footer>
      </main>

      {/* Floating mobile cart bar when browsing catalog */}
      {mobileSection === 'catalog' && totalCartItems > 0 && (
        <div className="fixed inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2 rounded-2xl border border-slate-700 bg-slate-900/95 px-3.5 py-2.5 text-xs text-white shadow-xl backdrop-blur-md lg:hidden dark:border-emerald-500/40">
          <div className="min-w-0 truncate tabular-nums">
            <span className="font-bold">
              {totalCartItems} {t(lang, 'qtyLabel')}
            </span>
            {activePlan && (
              <span className="ml-1.5 text-emerald-300">
                {activePlan.realTotal.toFixed(2)} {cur}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={openReceiptView}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/25"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {t(lang, 'basketTitle')}
            </button>
            <button
              type="button"
              onClick={openMapView}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-500"
            >
              <MapIcon className="h-3.5 w-3.5" />
              {t(lang, 'mapBtn')}
            </button>
          </div>
        </div>
      )}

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
