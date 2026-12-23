import type {
  CartItem,
  CityId,
  Language,
  LatLng,
  PurchaseHistoryEntry,
  ThemeMode,
  TransportMode,
} from '../types';

export interface LocalPrefs {
  lang: Language;
  theme: ThemeMode;
  city: CityId;
  onboardingDone: boolean;
  startLocation: LatLng | null;
  startAddress: string;
  transportMode: TransportMode;
  consumptionLPer100Km: number;
  fuelPricePerL: number;
  ownedCards: string[];
}

const KEYS = {
  prefs: 'cossmart_prefs_v1',
  cart: 'cossmart_cart_v1',
  history: 'cossmart_history_v1',
};

export const DEFAULT_PREFS: LocalPrefs = {
  lang: 'ro',
  theme: 'light',
  city: 'balti',
  onboardingDone: false,
  startLocation: null,
  startAddress: '',
  transportMode: 'car',
  consumptionLPer100Km: 7.5,
  fuelPricePerL: 28,
  ownedCards: ['local', 'linella', 'kaufland'],
};

export function loadPrefs(): LocalPrefs {
  try {
    const raw = localStorage.getItem(KEYS.prefs);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      consumptionLPer100Km:
        Number.isFinite(parsed.consumptionLPer100Km) && parsed.consumptionLPer100Km > 0
          ? parsed.consumptionLPer100Km
          : 7.5,
      fuelPricePerL:
        Number.isFinite(parsed.fuelPricePerL) && parsed.fuelPricePerL > 0
          ? parsed.fuelPricePerL
          : 28,
      ownedCards: Array.isArray(parsed.ownedCards) ? parsed.ownedCards : DEFAULT_PREFS.ownedCards,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: LocalPrefs): void {
  try {
    localStorage.setItem(KEYS.prefs, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEYS.cart);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((i) => typeof i?.productId === 'string' && Number(i?.qty) > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveCart(cart: CartItem[]): void {
  try {
    localStorage.setItem(KEYS.cart, JSON.stringify(cart));
  } catch {
    // Ignore
  }
}

export function loadHistory(): PurchaseHistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: PurchaseHistoryEntry[]): void {
  try {
    localStorage.setItem(KEYS.history, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore
  }
}

// URL share codec (UTF-8 safe Base64)
export function encodeShareUrl(city: CityId, cart: CartItem[]): string {
  const payload = JSON.stringify({ c: city, i: cart.map((x) => [x.productId, x.qty]) });
  const bytes = new TextEncoder().encode(payload);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL(window.location.href);
  url.searchParams.set('share', b64);
  return url.toString();
}

export function decodeShareFromUrl(): { city: CityId; cart: CartItem[] } | null {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('share');
    if (!param) return null;
    const b64 = param.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const bin = atob(b64 + pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed?.i)) return null;
    const cart: CartItem[] = parsed.i
      .filter((pair: unknown) => Array.isArray(pair) && typeof pair[0] === 'string' && Number(pair[1]) > 0)
      .map((pair: [string, number]) => ({ productId: pair[0], qty: Math.min(99, Math.round(pair[1])) }));
    if (cart.length === 0) return null;
    return {
      city: parsed.c === 'chisinau' ? 'chisinau' : 'balti',
      cart,
    };
  } catch {
    return null;
  }
}

// IndexedDB wallet for loyalty card QR / barcode images (100% local & private)
const IDB_NAME = 'loyalty_cards_db';
const IDB_STORE = 'card_images';

function openCardDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCardImage(chainId: string, dataUrl: string): Promise<void> {
  const db = await openCardDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, chainId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCardImage(chainId: string): Promise<string | null> {
  try {
    const db = await openCardDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(chainId);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getAllCardImages(): Promise<Record<string, string>> {
  try {
    const db = await openCardDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const out: Record<string, string> = {};
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            out[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return {};
  }
}

export async function deleteCardImage(chainId: string): Promise<void> {
  const db = await openCardDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(chainId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function compressImageFile(file: File, maxWidth = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
