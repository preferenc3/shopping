export type Language = 'ro' | 'ru' | 'en';
export type ThemeMode = 'light' | 'dark';
export type CityId = 'balti' | 'chisinau';
export type OptimizeMode = 'optimal' | 'nearest' | 'cheapest';
export type TransportMode = 'car' | 'walk';
export type BrowseMode = 'universal' | 'store' | 'live';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface StoreChain {
  id: string;
  name: string;
  category: string;
  cities: CityId[];
  color: string;
  emoji?: string;
  logoUrl?: string;
  hasCard: boolean;
  cardNameRo: string;
  cardNameRu: string;
  cardNameEn: string;
  searchQuery: string;
  is24hDefault: boolean;
}

export interface OpeningPeriodPoint {
  day: number;
  hour: number;
  minute: number;
}

export interface OpeningPeriod {
  open?: OpeningPeriodPoint;
  close?: OpeningPeriodPoint;
}

export interface StoreBranch {
  id: string;
  chainId: string;
  chainName: string;
  name: string;
  address: string;
  position: LatLng;
  openNow?: boolean;
  weekdayDescriptions?: string[];
  periods?: OpeningPeriod[];
  city: CityId;
}

export interface CatalogProduct {
  id: string;
  nameRo: string;
  nameRu: string;
  nameEn: string;
  category: string;
  unit: string;
  brand?: string;
  emoji?: string;
  imageUrl?: string;
  accent?: string;
  searchKeywords?: string;
  updatedAt: string;
}

export interface LiveDealItem {
  id: string;
  source: string;
  chainId: string | null;
  shopTitle: string;
  title: string;
  brand: string;
  unit: string;
  ean: string;
  priceMdl: number;
  oldPriceMdl: number | null;
  imageUrl: string;
  imageLargeUrl: string;
  dealUrl: string;
  catalogUrl?: string;
}

export interface CatalogOffer {
  id: string;
  productId: string;
  chainId: string;
  city: 'balti' | 'chisinau' | 'all';
  unitPrice: number;
  priceType: 'fixed' | 'approx';
  cardRequired: boolean;
  cardUnitPrice: number;
  minPromoQty: number;
  promoTotalPrice: number;
  promoLabelRo: string;
  promoLabelRu: string;
  promoLabelEn: string;
  validUntil: string;
  source: string;
  updatedAt: string;
}

export interface PriceProposal {
  id: string;
  submitterId: string;
  submitterName: string;
  city: CityId;
  chainId: string;
  storeName: string;
  productId: string;
  productName: string;
  currentPrice: number;
  proposedPrice: number;
  offerId?: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: string;
  createdAt: unknown;
  reviewedAt?: unknown;
}

export interface CartItem {
  productId: string;
  qty: number;
}

export interface PurchaseHistoryEntry {
  id: string;
  savedAt: string;
  city: CityId;
  stores: string[];
  receiptType: 'standard' | 'recommended';
  goodsTotal: number;
  fuelCost: number;
  totalCost: number;
  distanceKm: number;
  items: {
    productId: string;
    name: string;
    qty: number;
    storeName: string;
    totalPrice: number;
    unitPrice: number;
  }[];
}

export interface EvaluatedItem {
  product: CatalogProduct;
  requestedQty: number;
  chosenQty: number;
  offer: CatalogOffer;
  branch: StoreBranch;
  totalPrice: number;
  effectiveUnitPrice: number;
  autoUpgraded: boolean;
  autoUpgradeReason: 'cheaper_total' | 'same_total_more_qty' | null;
  cardApplied: boolean;
  missingCardWarning: boolean;
  promoNote: string;
  isRecommendedUpgrade?: boolean;
  extraCostVsStandard?: number;
  unitSavingVsStandard?: number;
  recommendedAltStore?: string;
}

export interface RouteStop {
  branch: StoreBranch;
  items: EvaluatedItem[];
  subtotal: number;
}

export interface ReceiptPlan {
  type: 'standard' | 'recommended';
  stops: RouteStop[];
  items: EvaluatedItem[];
  unavailableProducts: CatalogProduct[];
  goodsTotal: number;
  distanceKm: number;
  durationMinutes: number;
  fuelCost: number;
  realTotal: number;
  encodedPolyline?: string;
  googleMapsUrl: string;
  isRealRoute: boolean;
}

export interface OptimizationResult {
  mode: OptimizeMode;
  standard: ReceiptPlan;
  recommended: ReceiptPlan;
  hasRecommendedDiff: boolean;
  recommendedDeltaCost: number;
  comparisonNote: string;
  alternatives: {
    label: string;
    goodsTotal: number;
    distanceKm: number;
    fuelCost: number;
    realTotal: number;
    storesCount: number;
  }[];
}
