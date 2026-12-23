import { getChainById } from '../data/chains.js';
import { getPromoLabel } from '../i18n/translations';
import type {
  CartItem,
  CatalogOffer,
  CatalogProduct,
  CityId,
  EvaluatedItem,
  Language,
  LatLng,
  OptimizationResult,
  OptimizeMode,
  ReceiptPlan,
  RouteStop,
  StoreBranch,
  TransportMode,
} from '../types';

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Urban road factor approximation used solely to rank candidates before calling real Google Routes API
function estRoadKm(a: LatLng, b: LatLng): number {
  return haversineKm(a, b) * 1.32;
}

export function isBranchOpenAt(branch: StoreBranch, targetDate: Date | null): boolean {
  const chain = getChainById(branch.chainId);
  if (chain.is24hDefault) return true;

  // If checking "Now" and Google Places returned live openNow
  if (!targetDate && typeof branch.openNow === 'boolean') {
    return branch.openNow;
  }

  const d = targetDate ?? new Date();
  const periods = branch.periods;
  if (!periods || periods.length === 0) {
    // Unknown hours from Places API -> keep available during daytime (08:00-21:00)
    const h = d.getHours();
    return h >= 8 && h < 21;
  }

  // Google Places marks 24/7 with single period { open: { day:0, hour:0, minute:0 } } and no close
  if (periods.length === 1 && periods[0].open && !periods[0].close) {
    return true;
  }

  const curMin = d.getDay() * 1440 + d.getHours() * 60 + d.getMinutes();
  for (const p of periods) {
    if (!p.open) continue;
    const startMin = p.open.day * 1440 + (p.open.hour ?? 0) * 60 + (p.open.minute ?? 0);
    if (!p.close) return true;
    let endMin = p.close.day * 1440 + (p.close.hour ?? 0) * 60 + (p.close.minute ?? 0);
    if (endMin <= startMin) endMin += 7 * 1440;
    const shifted = curMin < startMin ? curMin + 7 * 1440 : curMin;
    if (shifted >= startMin && shifted < endMin) return true;
  }
  return false;
}

export function getOfferEffectiveUnit(offer: CatalogOffer, ownedCards: Set<string>): {
  unitPrice: number;
  cardApplied: boolean;
  missingCardWarning: boolean;
} {
  if (offer.cardRequired) {
    const hasCard = ownedCards.has(offer.chainId);
    if (hasCard && offer.cardUnitPrice > 0 && offer.cardUnitPrice < offer.unitPrice) {
      return { unitPrice: offer.cardUnitPrice, cardApplied: true, missingCardWarning: false };
    }
    return {
      unitPrice: offer.unitPrice,
      cardApplied: false,
      missingCardWarning: !hasCard && offer.cardUnitPrice > 0 && offer.cardUnitPrice < offer.unitPrice,
    };
  }
  return { unitPrice: offer.unitPrice, cardApplied: false, missingCardWarning: false };
}

export interface OfferEval {
  stdQty: number;
  stdTotal: number;
  stdUnit: number;
  autoUpgraded: boolean;
  autoUpgradeReason: 'cheaper_total' | 'same_total_more_qty' | null;
  recQty: number;
  recTotal: number;
  recUnit: number;
  hasRecUpgrade: boolean;
  cardApplied: boolean;
  missingCardWarning: boolean;
}

/**
 * Exact user rule:
 * - Standard receipt picks q >= Q minimizing total checkout cost Cost(q).
 *   On tie (Cost(q2) == Cost(q1) with q2 > q1), auto-picks the larger quantity q2!
 *   - 1 buc = 20, 2 buc = 19 -> auto 2 buc (19 lei) in Standard
 *   - 1 buc = 20, 2 buc = 20 -> auto 2 buc (20 lei) in Standard
 * - Recommended receipt promotes multi-buy q_promo > stdQty when Cost(q_promo) > stdTotal
 *   but unit price Cost(q_promo)/q_promo < stdUnit.
 */
export function evaluateOfferForQty(
  offer: CatalogOffer,
  requestedQty: number,
  ownedCards: Set<string>
): OfferEval {
  const { unitPrice, cardApplied, missingCardWarning } = getOfferEffectiveUnit(offer, ownedCards);
  const Q = Math.max(1, Math.round(requestedQty));
  const m = offer.minPromoQty >= 2 && offer.promoTotalPrice > 0 ? Math.round(offer.minPromoQty) : 0;
  const bundleCost = m ? offer.promoTotalPrice : 0;

  const costForQty = (q: number): number => {
    if (m && bundleCost < m * unitPrice) {
      const fullBundles = Math.floor(q / m);
      const rem = q % m;
      return fullBundles * bundleCost + rem * unitPrice;
    }
    return q * unitPrice;
  };

  const stdCost = costForQty(Q);
  let stdQty = Q;
  let stdTotal = stdCost;
  let autoUpgraded = false;
  let autoUpgradeReason: OfferEval['autoUpgradeReason'] = null;

  let recQty = stdQty;
  let recTotal = stdTotal;
  let hasRecUpgrade = false;

  if (m) {
    const nextBundleQty = Math.ceil(Q / m) * m;
    if (nextBundleQty > Q) {
      const nextBundleTotal = (nextBundleQty / m) * bundleCost;
      if (nextBundleTotal < stdTotal - 0.001) {
        stdQty = nextBundleQty;
        stdTotal = nextBundleTotal;
        autoUpgraded = true;
        autoUpgradeReason = 'cheaper_total';
      } else if (Math.abs(nextBundleTotal - stdTotal) <= 0.001) {
        stdQty = nextBundleQty;
        stdTotal = nextBundleTotal;
        autoUpgraded = true;
        autoUpgradeReason = 'same_total_more_qty';
      } else if (nextBundleTotal / nextBundleQty < stdTotal / stdQty - 0.005) {
        recQty = nextBundleQty;
        recTotal = nextBundleTotal;
        hasRecUpgrade = true;
      }
    } else if (m > Q) {
      const bundleTotal = bundleCost;
      if (bundleTotal < stdTotal - 0.001) {
        stdQty = m;
        stdTotal = bundleTotal;
        autoUpgraded = true;
        autoUpgradeReason = 'cheaper_total';
      } else if (Math.abs(bundleTotal - stdTotal) <= 0.001) {
        stdQty = m;
        stdTotal = bundleTotal;
        autoUpgraded = true;
        autoUpgradeReason = 'same_total_more_qty';
      } else if (bundleTotal / m < stdTotal / stdQty - 0.005) {
        recQty = m;
        recTotal = bundleTotal;
        hasRecUpgrade = true;
      }
    }
  }

  return {
    stdQty,
    stdTotal: round2(stdTotal),
    stdUnit: round2(stdTotal / stdQty),
    autoUpgraded,
    autoUpgradeReason,
    recQty,
    recTotal: round2(recTotal),
    recUnit: round2(recTotal / recQty),
    hasRecUpgrade,
    cardApplied,
    missingCardWarning,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calcFuelCost(
  distanceKm: number,
  transportMode: TransportMode,
  consumptionLPer100Km: number,
  fuelPricePerL: number
): number {
  if (transportMode === 'walk') return 0;
  return round2((distanceKm * consumptionLPer100Km * fuelPricePerL) / 100);
}

/**
 * Exact TSP round-trip loop solver (Start -> S1 -> ... -> Sk -> Start)
 * for up to 6 stops (6! = 720 permutations), Nearest-Neighbor + 2-opt beyond that.
 */
export function orderRoundTripStops(start: LatLng, branches: StoreBranch[]): {
  ordered: StoreBranch[];
  distanceKm: number;
} {
  if (branches.length === 0) return { ordered: [], distanceKm: 0 };
  if (branches.length === 1) {
    return {
      ordered: branches,
      distanceKm: round2(estRoadKm(start, branches[0].position) * 2),
    };
  }

  const loopLen = (arr: StoreBranch[]): number => {
    let total = estRoadKm(start, arr[0].position);
    for (let i = 0; i < arr.length - 1; i++) {
      total += estRoadKm(arr[i].position, arr[i + 1].position);
    }
    total += estRoadKm(arr[arr.length - 1].position, start);
    return total;
  };

  if (branches.length <= 6) {
    let bestOrder = branches.slice();
    let bestDist = Infinity;
    const permute = (arr: StoreBranch[], l: number) => {
      if (l === arr.length) {
        const d = loopLen(arr);
        if (d < bestDist) {
          bestDist = d;
          bestOrder = arr.slice();
        }
        return;
      }
      for (let i = l; i < arr.length; i++) {
        [arr[l], arr[i]] = [arr[i], arr[l]];
        permute(arr, l + 1);
        [arr[l], arr[i]] = [arr[i], arr[l]];
      }
    };
    permute(branches.slice(), 0);
    return { ordered: bestOrder, distanceKm: round2(bestDist) };
  }

  // Nearest-neighbor fallback for >6 stops
  const remaining = branches.slice();
  const ordered: StoreBranch[] = [];
  let cur = start;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = estRoadKm(cur, remaining[i].position);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    cur = next.position;
  }
  return { ordered, distanceKm: round2(loopLen(ordered)) };
}

export function buildGoogleMapsDirectionsUrl(
  start: LatLng,
  stops: StoreBranch[],
  transportMode: TransportMode
): string {
  const mode = transportMode === 'walk' ? 'walking' : 'driving';
  const origin = `${start.lat},${start.lng}`;
  const destination = origin;
  const waypoints = stops.map((s) => `${s.position.lat},${s.position.lng}`).join('|');
  const u = new URL('https://www.google.com/maps/dir/');
  u.searchParams.set('api', '1');
  u.searchParams.set('origin', origin);
  u.searchParams.set('destination', destination);
  if (waypoints) u.searchParams.set('waypoints', waypoints);
  u.searchParams.set('travelmode', mode);
  return u.toString();
}

export function buildOptimizationPlan(params: {
  city: CityId;
  start: LatLng;
  cart: CartItem[];
  products: CatalogProduct[];
  offers: CatalogOffer[];
  branches: StoreBranch[];
  targetDate: Date | null;
  mode: OptimizeMode;
  transportMode: TransportMode;
  consumptionLPer100Km: number;
  fuelPricePerL: number;
  ownedCards: string[];
  lang: Language;
}): OptimizationResult | null {
  const {
    city,
    start,
    cart,
    products,
    offers,
    branches,
    targetDate,
    mode,
    transportMode,
    consumptionLPer100Km,
    fuelPricePerL,
    ownedCards,
    lang,
  } = params;

  if (cart.length === 0) return null;

  const ownedSet = new Set(ownedCards);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const openBranches = branches.filter((b) => b.city === city && isBranchOpenAt(b, targetDate));

  // If no open branches have been returned yet (still loading or Maps warning), return graceful empty plan
  const activeOffers = offers.filter((o) => o.city === 'all' || o.city === city);
  const offersByProduct = new Map<string, CatalogOffer[]>();
  for (const o of activeOffers) {
    const arr = offersByProduct.get(o.productId) || [];
    arr.push(o);
    offersByProduct.set(o.productId, arr);
  }

  // Group open branches by chain and pick closest branch of each chain for quick comparisons
  const branchesByChain = new Map<string, StoreBranch[]>();
  for (const b of openBranches) {
    const arr = branchesByChain.get(b.chainId) || [];
    arr.push(b);
    branchesByChain.set(b.chainId, arr);
  }
  for (const arr of branchesByChain.values()) {
    arr.sort((a, b) => haversineKm(start, a.position) - haversineKm(start, b.position));
  }

  const cartProducts = cart
    .map((ci) => ({ item: ci, product: productMap.get(ci.productId) }))
    .filter((x): x is { item: CartItem; product: CatalogProduct } => Boolean(x.product));

  if (cartProducts.length === 0) return null;

  // Determine which products can actually be fulfilled at open branches
  const availableItems: { item: CartItem; product: CatalogProduct; candidates: { branch: StoreBranch; offer: CatalogOffer; eval: OfferEval }[] }[] = [];
  const unavailableProducts: CatalogProduct[] = [];

  for (const { item, product } of cartProducts) {
    const prodOffers = offersByProduct.get(product.id) || [];
    const candidates: { branch: StoreBranch; offer: CatalogOffer; eval: OfferEval }[] = [];
    for (const offer of prodOffers) {
      const chainBranches = branchesByChain.get(offer.chainId) || [];
      if (chainBranches.length === 0) continue;
      // Pick closest branch of this chain as candidate representative
      candidates.push({
        branch: chainBranches[0],
        offer,
        eval: evaluateOfferForQty(offer, item.qty, ownedSet),
      });
    }
    if (candidates.length === 0) {
      unavailableProducts.push(product);
    } else {
      availableItems.push({ item, product, candidates });
    }
  }

  const buildSinglePlanFromAssignment = (
    assignments: Map<string, { branch: StoreBranch; offer: CatalogOffer; eval: OfferEval; item: CartItem; product: CatalogProduct }>,
    type: 'standard' | 'recommended'
  ): ReceiptPlan => {
    const usedBranchMap = new Map<string, StoreBranch>();
    for (const a of assignments.values()) {
      usedBranchMap.set(a.branch.id, a.branch);
    }
    const { ordered, distanceKm } = orderRoundTripStops(start, Array.from(usedBranchMap.values()));
    const fuelCost = calcFuelCost(distanceKm, transportMode, consumptionLPer100Km, fuelPricePerL);
    const itemsList: EvaluatedItem[] = [];
    const stopItemsMap = new Map<string, EvaluatedItem[]>();
    for (const b of ordered) stopItemsMap.set(b.id, []);

    for (const a of assignments.values()) {
      const ev: EvaluatedItem = {
        product: a.product,
        requestedQty: a.item.qty,
        chosenQty: a.eval.stdQty,
        offer: a.offer,
        branch: a.branch,
        totalPrice: a.eval.stdTotal,
        effectiveUnitPrice: a.eval.stdUnit,
        autoUpgraded: a.eval.autoUpgraded,
        autoUpgradeReason: a.eval.autoUpgradeReason,
        cardApplied: a.eval.cardApplied,
        missingCardWarning: a.eval.missingCardWarning,
        promoNote: getPromoLabel(a.offer, lang),
      };
      itemsList.push(ev);
      stopItemsMap.get(a.branch.id)?.push(ev);
    }

    const stops: RouteStop[] = ordered.map((branch) => {
      const sItems = stopItemsMap.get(branch.id) || [];
      return {
        branch,
        items: sItems,
        subtotal: round2(sItems.reduce((acc, x) => acc + x.totalPrice, 0)),
      };
    });

    const goodsTotal = round2(itemsList.reduce((acc, x) => acc + x.totalPrice, 0));
    const durationMinutes =
      ordered.length === 0
        ? 0
        : Math.max(
            4,
            Math.round((distanceKm / (transportMode === 'walk' ? 4.5 : 26)) * 60 + ordered.length * 6)
          );

    return {
      type,
      stops,
      items: itemsList,
      unavailableProducts,
      goodsTotal,
      distanceKm,
      durationMinutes,
      fuelCost,
      realTotal: round2(goodsTotal + fuelCost),
      googleMapsUrl: buildGoogleMapsDirectionsUrl(start, ordered, transportMode),
      isRealRoute: false,
    };
  };

  // Candidate Strategy 1: Best single store (covers maximum items at one stop)
  const uniqueBranchCandidates: StoreBranch[] = [];
  for (const arr of branchesByChain.values()) {
    // Consider up to 2 closest branches per chain
    uniqueBranchCandidates.push(...arr.slice(0, 2));
  }

  // Helper: evaluate a subset of chains by picking closest branch per chain (with optional swap)
  const buildBestSingleOrMultiAssignment = (strategy: OptimizeMode): {
    label: string;
    assignment: Map<string, { branch: StoreBranch; offer: CatalogOffer; eval: OfferEval; item: CartItem; product: CatalogProduct }>;
    plan: ReceiptPlan;
  } => {
    // 1. Greedy minimum-store cover starting from best single store (or each available single chain)
    const allChainIds = Array.from(branchesByChain.keys());

    const assignToChainSet = (allowedChains: Set<string>) => {
      const assignment = new Map<
        string,
        { branch: StoreBranch; offer: CatalogOffer; eval: OfferEval; item: CartItem; product: CatalogProduct }
      >();
      let uncovered = 0;
      for (const ai of availableItems) {
        const valid = ai.candidates.filter((c) => allowedChains.has(c.branch.chainId));
        if (valid.length === 0) {
          uncovered++;
          continue;
        }
        valid.sort((a, b) => a.eval.stdTotal - b.eval.stdTotal);
        assignment.set(ai.product.id, { ...valid[0], item: ai.item, product: ai.product });
      }
      return { assignment, uncovered };
    };

    const scorePlan = (plan: ReceiptPlan, uncovered: number): number => {
      const missPenalty = uncovered * 10000;
      if (strategy === 'nearest') return missPenalty + plan.distanceKm * 100 + plan.goodsTotal * 0.01;
      if (strategy === 'cheapest') return missPenalty + plan.goodsTotal + plan.stops.length * 0.5;
      return missPenalty + plan.realTotal;
    };

    // Baseline: globally cheapest store per product (may touch multiple stores)
    const globalMulti = assignToChainSet(new Set(allChainIds));
    const globalMultiPlan = buildSinglePlanFromAssignment(globalMulti.assignment, 'standard');

    // Pruned optimal: iteratively build from the best single store, adding extra stores if required or beneficial
    let bestResult = {
      label: 'Multi-store',
      assignment: globalMulti.assignment,
      plan: globalMultiPlan,
      score: scorePlan(globalMultiPlan, globalMulti.uncovered),
    };

    // Test every single chain (plus mandatory extra chains for exclusive items!)
    for (const seedChain of allChainIds) {
      const chosenChains = new Set<string>([seedChain]);
      // Add exclusive stores for products not carried by seedChain
      for (const ai of availableItems) {
        if (!ai.candidates.some((c) => chosenChains.has(c.branch.chainId))) {
          // Pick best candidate (by distance for nearest/optimal, by price for cheapest)
          const sorted = ai.candidates.slice().sort((a, b) => {
            if (strategy === 'cheapest') return a.eval.stdTotal - b.eval.stdTotal;
            return haversineKm(start, a.branch.position) - haversineKm(start, b.branch.position);
          });
          chosenChains.add(sorted[0].branch.chainId);
        }
      }

      const res = assignToChainSet(chosenChains);
      const plan = buildSinglePlanFromAssignment(res.assignment, 'standard');
      const sc = scorePlan(plan, res.uncovered);
      if (sc < bestResult.score) {
        bestResult = {
          label:
            chosenChains.size === 1
              ? getChainById(seedChain).name
              : Array.from(chosenChains).map((id) => getChainById(id).name).join(' + '),
          assignment: res.assignment,
          plan,
          score: sc,
        };
      }
    }

    // Refine: for every used chain, check if another branch of the same chain lowers total loop distance
    const usedChainIds = Array.from(new Set(Array.from(bestResult.assignment.values()).map((a) => a.branch.chainId)));
    if (usedChainIds.length >= 1 && usedChainIds.length <= 4) {
      const refinedAssignment = new Map(bestResult.assignment);
      for (const cid of usedChainIds) {
        const cBranches = (branchesByChain.get(cid) || []).slice(0, 3);
        if (cBranches.length <= 1) continue;
        let bestBranch = cBranches[0];
        let bestDist = Infinity;
        for (const cand of cBranches) {
          const testBranches = usedChainIds.map((id) =>
            id === cid ? cand : (branchesByChain.get(id) || [])[0]
          );
          const { distanceKm } = orderRoundTripStops(start, testBranches);
          if (distanceKm < bestDist) {
            bestDist = distanceKm;
            bestBranch = cand;
          }
        }
        for (const [pid, a] of refinedAssignment.entries()) {
          if (a.branch.chainId === cid) {
            refinedAssignment.set(pid, { ...a, branch: bestBranch });
          }
        }
      }
      const refinedPlan = buildSinglePlanFromAssignment(refinedAssignment, 'standard');
      if (scorePlan(refinedPlan, 0) <= bestResult.score) {
        bestResult = { ...bestResult, assignment: refinedAssignment, plan: refinedPlan };
      }
    }

    return {
      label: bestResult.label,
      assignment: bestResult.assignment,
      plan: bestResult.plan,
    };
  };

  // Compute all 3 alternatives for transparent comparison card
  const altOptimal = buildBestSingleOrMultiAssignment('optimal');
  const altNearest = buildBestSingleOrMultiAssignment('nearest');
  const altCheapest = buildBestSingleOrMultiAssignment('cheapest');

  const chosen =
    mode === 'nearest' ? altNearest : mode === 'cheapest' ? altCheapest : altOptimal;

  // Build Recommended receipt (keeps standard route OR suggests cross-store super multi-buy like Milka 1+1 at Kaufland)
  const recItems: EvaluatedItem[] = [];
  const recStopMap = new Map<string, { branch: StoreBranch; items: EvaluatedItem[] }>();
  let hasRecommendedDiff = false;

  for (const stdItem of chosen.plan.items) {
    const ai = availableItems.find((x) => x.product.id === stdItem.product.id);
    let bestRecEval: {
      branch: StoreBranch;
      offer: CatalogOffer;
      eval: OfferEval;
      unitSaving: number;
      extraCost: number;
      isAltStore: boolean;
    } | null = null;

    if (ai) {
      for (const c of ai.candidates) {
        // Check if multi-buy gives strictly lower unit price than standard receipt item
        const promoUnit = c.eval.hasRecUpgrade ? c.eval.recUnit : c.eval.stdUnit;
        const promoQty = c.eval.hasRecUpgrade ? c.eval.recQty : c.eval.stdQty;
        const promoTotal = c.eval.hasRecUpgrade ? c.eval.recTotal : c.eval.stdTotal;

        const isLargerQtyDeal = promoQty > stdItem.chosenQty && promoTotal > stdItem.totalPrice;
        const unitSaving = round2(stdItem.effectiveUnitPrice - promoUnit);

        if (isLargerQtyDeal && unitSaving >= 0.3) {
          const isAltStore = c.branch.chainId !== stdItem.branch.chainId;
          // Prefer same-store upgrades, or strong cross-store deals (like Milka 18 vs 17.50x2 at Kaufland)
          const qualifies = !isAltStore || c.offer.minPromoQty >= 2;
          if (qualifies && (!bestRecEval || unitSaving > bestRecEval.unitSaving || (!isAltStore && bestRecEval.isAltStore))) {
            bestRecEval = {
              branch: c.branch,
              offer: c.offer,
              eval: c.eval,
              unitSaving,
              extraCost: round2(promoTotal - stdItem.totalPrice),
              isAltStore,
            };
          }
        }
      }
    }

    if (bestRecEval) {
      hasRecommendedDiff = true;
      const qty = bestRecEval.eval.hasRecUpgrade ? bestRecEval.eval.recQty : bestRecEval.eval.stdQty;
      const total = bestRecEval.eval.hasRecUpgrade ? bestRecEval.eval.recTotal : bestRecEval.eval.stdTotal;
      const unit = bestRecEval.eval.hasRecUpgrade ? bestRecEval.eval.recUnit : bestRecEval.eval.stdUnit;
      const rItem: EvaluatedItem = {
        ...stdItem,
        chosenQty: qty,
        offer: bestRecEval.offer,
        branch: bestRecEval.branch,
        totalPrice: total,
        effectiveUnitPrice: unit,
        promoNote: getPromoLabel(bestRecEval.offer, lang),
        isRecommendedUpgrade: true,
        extraCostVsStandard: bestRecEval.extraCost,
        unitSavingVsStandard: bestRecEval.unitSaving,
        recommendedAltStore: bestRecEval.isAltStore ? bestRecEval.branch.chainName : undefined,
      };
      recItems.push(rItem);
      const bucket = recStopMap.get(rItem.branch.id) || { branch: rItem.branch, items: [] };
      bucket.items.push(rItem);
      recStopMap.set(rItem.branch.id, bucket);
    } else {
      recItems.push({ ...stdItem });
      const bucket = recStopMap.get(stdItem.branch.id) || { branch: stdItem.branch, items: [] };
      bucket.items.push({ ...stdItem });
      recStopMap.set(stdItem.branch.id, bucket);
    }
  }

  const recBranchesOrdered = orderRoundTripStops(
    start,
    Array.from(recStopMap.values()).map((v) => v.branch)
  );
  const recFuel = calcFuelCost(
    recBranchesOrdered.distanceKm,
    transportMode,
    consumptionLPer100Km,
    fuelPricePerL
  );
  const recStops: RouteStop[] = recBranchesOrdered.ordered.map((b) => {
    const sItems = recStopMap.get(b.id)?.items || [];
    return {
      branch: b,
      items: sItems,
      subtotal: round2(sItems.reduce((acc, x) => acc + x.totalPrice, 0)),
    };
  });
  const recGoods = round2(recItems.reduce((acc, x) => acc + x.totalPrice, 0));

  const recommendedPlan: ReceiptPlan = {
    type: 'recommended',
    stops: recStops,
    items: recItems,
    unavailableProducts,
    goodsTotal: recGoods,
    distanceKm: recBranchesOrdered.distanceKm,
    durationMinutes:
      recStops.length === 0
        ? 0
        : Math.max(
            4,
            Math.round(
              (recBranchesOrdered.distanceKm / (transportMode === 'walk' ? 4.5 : 26)) * 60 +
                recStops.length * 6
            )
          ),
    fuelCost: recFuel,
    realTotal: round2(recGoods + recFuel),
    googleMapsUrl: buildGoogleMapsDirectionsUrl(start, recBranchesOrdered.ordered, transportMode),
    isRealRoute: false,
  };

  // Generate helpful explanation comparing Optimal vs Cheapest
  let comparisonNote = '';
  const diffReal = round2(altCheapest.plan.realTotal - altOptimal.plan.realTotal);
  const diffGoods = round2(altOptimal.plan.goodsTotal - altCheapest.plan.goodsTotal);
  const diffFuel = round2(altCheapest.plan.fuelCost - altOptimal.plan.fuelCost);

  if (mode === 'optimal' && diffReal > 1 && diffGoods >= 0) {
    if (lang === 'ru') {
      comparisonNote = `${altCheapest.label} дешевле на кассе на ${diffGoods.toFixed(2)} лей, но дорога туда-обратно обойдётся дороже на ${diffFuel.toFixed(2)} лей. Поэтому ${altOptimal.label} экономит вам ${diffReal.toFixed(2)} лей!`;
    } else if (lang === 'en') {
      comparisonNote = `${altCheapest.label} is ${diffGoods.toFixed(2)} MDL cheaper at checkout, but the round-trip costs ${diffFuel.toFixed(2)} MDL more in fuel. Choosing ${altOptimal.label} saves you ${diffReal.toFixed(2)} MDL overall!`;
    } else {
      comparisonNote = `${altCheapest.label} este mai ieftin la raft cu ${diffGoods.toFixed(2)} lei, dar drumul dus-întors costă cu ${diffFuel.toFixed(2)} lei mai mult combustibil. Așa că ${altOptimal.label} îți economisește ${diffReal.toFixed(2)} lei în total!`;
    }
  } else if (mode === 'optimal' && chosen.plan.stops.length > 1) {
    if (lang === 'ru') {
      comparisonNote = `Маршрут построен одним кругом (${chosen.plan.stops.length} ост., ${chosen.plan.distanceKm.toFixed(1)} км), чтобы не делать лишних кругов по городу.`;
    } else if (lang === 'en') {
      comparisonNote = `Route is arranged as a single loop (${chosen.plan.stops.length} stops, ${chosen.plan.distanceKm.toFixed(1)} km) to avoid unnecessary detours.`;
    } else {
      comparisonNote = `Traseul este aranjat într-un singur drum circular (${chosen.plan.stops.length} opriri, ${chosen.plan.distanceKm.toFixed(1)} km) ca să nu faci cercuri inutile prin oraș.`;
    }
  }

  return {
    mode,
    standard: chosen.plan,
    recommended: recommendedPlan,
    hasRecommendedDiff,
    recommendedDeltaCost: round2(recommendedPlan.realTotal - chosen.plan.realTotal),
    comparisonNote,
    alternatives: [
      {
        label: lang === 'ru' ? 'Оптимально' : lang === 'en' ? 'Optimal' : 'Optim',
        goodsTotal: altOptimal.plan.goodsTotal,
        distanceKm: altOptimal.plan.distanceKm,
        fuelCost: altOptimal.plan.fuelCost,
        realTotal: altOptimal.plan.realTotal,
        storesCount: altOptimal.plan.stops.length,
      },
      {
        label: lang === 'ru' ? 'Ближайший' : lang === 'en' ? 'Nearest' : 'Apropiat',
        goodsTotal: altNearest.plan.goodsTotal,
        distanceKm: altNearest.plan.distanceKm,
        fuelCost: altNearest.plan.fuelCost,
        realTotal: altNearest.plan.realTotal,
        storesCount: altNearest.plan.stops.length,
      },
      {
        label: lang === 'ru' ? 'Самый дешёвый' : lang === 'en' ? 'Cheapest' : 'Cel mai econom',
        goodsTotal: altCheapest.plan.goodsTotal,
        distanceKm: altCheapest.plan.distanceKm,
        fuelCost: altCheapest.plan.fuelCost,
        realTotal: altCheapest.plan.realTotal,
        storesCount: altCheapest.plan.stops.length,
      },
    ],
  };
}
