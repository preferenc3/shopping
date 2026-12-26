import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Check,
  XCircle,
  LogIn,
  LogOut,
  ExternalLink,
  PlusCircle,
  ImagePlus,
  Loader2,
} from 'lucide-react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  ensureLocalhostAuthOrigin,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { PRODUCT_CATEGORIES, STORE_CHAINS, getChainById } from '../data/chains.js';
import { getProductName, t } from '../i18n/translations';
import { ModalDialog } from './ui/ModalDialog';
import { ProductThumb } from './ui/ProductThumb';
import { StoreBadge } from './ui/StoreBadge';
import type { CatalogProduct, CityId, Language, PriceProposal } from '../types';

interface AdminModalProps {
  lang: Language;
  city: CityId;
  products: CatalogProduct[];
  onCatalogUpdated: (adminIdToken?: string) => void;
  onClose: () => void;
}

function createdAtMs(val: unknown): number {
  if (!val) return 0;
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function AdminModal({ lang, city, products, onCatalogUpdated, onClose }: AdminModalProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [proposals, setProposals] = useState<PriceProposal[]>([]);
  const [tab, setTab] = useState<'proposals' | 'edit'>('proposals');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showBrowserFallback, setShowBrowserFallback] = useState(
    typeof window !== 'undefined' && window.self !== window.top
  );

  // Admin offer editor state
  const [editProdId, setEditProdId] = useState(products[0]?.id || '');
  const [editChainId, setEditChainId] = useState('local');
  const [editCity, setEditCity] = useState<'all' | 'balti' | 'chisinau'>('all');
  const [editPrice, setEditPrice] = useState('8.00');
  const [editPriceType, setEditPriceType] = useState<'fixed' | 'approx'>('fixed');
  const [editMinQty, setEditMinQty] = useState('');
  const [editPromoTotal, setEditPromoTotal] = useState('');

  // Admin new product state
  const [newNameRo, setNewNameRo] = useState('');
  const [newNameRu, setNewNameRu] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newCat, setNewCat] = useState('pantry');
  const [newUnit, setNewUnit] = useState('1 buc');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [findingPhoto, setFindingPhoto] = useState(false);

  const isAdmin = Boolean(user && user.email === ADMIN_EMAIL && user.emailVerified);

  useEffect(() => {
    let unsubProposals: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      unsubProposals?.();
      unsubProposals = null;
      setProposals([]);
      if (!u) return;

      const q =
        u.email === ADMIN_EMAIL && u.emailVerified
          ? query(collection(db, 'price_proposals'))
          : query(collection(db, 'price_proposals'), where('submitterId', '==', u.uid));

      unsubProposals = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs
            .map((d) => ({ ...(d.data() as Omit<PriceProposal, 'id'>), id: d.id }))
            .sort((a, b) => createdAtMs(b.createdAt) - createdAtMs(a.createdAt));
          setProposals(items);
        },
        (err) => {
          setError(err.message);
          handleFirestoreError(err, OperationType.LIST, 'price_proposals');
        }
      );
    });

    return () => {
      unsubProposals?.();
      unsubAuth();
    };
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const invalidateCacheWithAdminToken = async (u: User) => {
    try {
      const idToken = await u.getIdToken();
      await fetch('/api/catalog/invalidate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      onCatalogUpdated(idToken);
    } catch {
      onCatalogUpdated();
    }
  };

  const handleSignIn = async () => {
    if (ensureLocalhostAuthOrigin()) return;
    setError(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowBrowserFallback(true);
      }
      setError((err as Error)?.message || 'Sign-in failed.');
    }
  };

  const handleApprove = async (p: PriceProposal) => {
    if (!isAdmin || !user) return;
    setError(null);
    try {
      const cityOfferId = `${p.productId}__${p.chainId}__${p.city}`;
      const allOfferId = `${p.productId}__${p.chainId}__all`;
      const targetCity: 'all' | 'balti' | 'chisinau' =
        p.offerId === allOfferId ? 'all' : p.city;
      const offerId = targetCity === 'all' ? allOfferId : cityOfferId;

      if (p.offerId && p.offerId !== cityOfferId && p.offerId !== allOfferId) {
        setError('Propunerea conține un ID de ofertă invalid și nu poate fi aprobată.');
        return;
      }

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'catalog_offers', offerId),
        {
          id: offerId,
          productId: p.productId,
          chainId: p.chainId,
          city: targetCity,
          unitPrice: p.proposedPrice,
          priceType: 'fixed',
          cardRequired: false,
          cardUnitPrice: p.proposedPrice,
          minPromoQty: 0,
          promoTotalPrice: 0,
          promoLabelRo: '',
          promoLabelRu: '',
          promoLabelEn: '',
          validUntil: '',
          source: `Verificat de Admin (${new Date().toLocaleDateString('ro-MD')})`,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      batch.update(doc(db, 'price_proposals', p.id), {
        status: 'approved',
        reviewedBy: user.uid,
        reviewedAt: serverTimestamp(),
      });
      await batch.commit();
      await invalidateCacheWithAdminToken(user);
      const canonicalProd = products.find((pr) => pr.id === p.productId);
      flash(`Acceptat: ${canonicalProd ? getProductName(canonicalProd, lang) : p.productName} -> ${p.proposedPrice.toFixed(2)} lei`);
    } catch (err) {
      setError((err as Error)?.message || 'Error approving proposal');
      handleFirestoreError(err, OperationType.WRITE, `price_proposals/${p.id}`);
    }
  };

  const handleReject = async (p: PriceProposal) => {
    if (!isAdmin || !user) return;
    setError(null);
    try {
      await updateDoc(doc(db, 'price_proposals', p.id), {
        status: 'rejected',
        reviewedBy: user.uid,
        reviewedAt: serverTimestamp(),
      });
      flash(`Respins: ${p.productName}`);
    } catch (err) {
      setError((err as Error)?.message || 'Error rejecting proposal');
      handleFirestoreError(err, OperationType.UPDATE, `price_proposals/${p.id}`);
    }
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    const price = Number(editPrice.replace(',', '.'));
    if (!editProdId || !Number.isFinite(price) || price <= 0) return;

    const minQty = Number(editMinQty) >= 2 ? Math.round(Number(editMinQty)) : 0;
    const promoTotal =
      minQty >= 2 && Number(editPromoTotal.replace(',', '.')) > 0
        ? Math.round(Number(editPromoTotal.replace(',', '.')) * 100) / 100
        : 0;
    const normalizedMinQty = promoTotal > 0 ? minQty : 0;
    const offerId = `${editProdId}__${editChainId}__${editCity}`;
    const promoLabel =
      normalizedMinQty && promoTotal ? `${normalizedMinQty} buc = ${promoTotal.toFixed(2)} lei` : '';

    try {
      await setDoc(doc(db, 'catalog_offers', offerId), {
        id: offerId,
        productId: editProdId,
        chainId: editChainId,
        city: editCity,
        unitPrice: Math.round(price * 100) / 100,
        priceType: editPriceType,
        cardRequired: false,
        cardUnitPrice: Math.round(price * 100) / 100,
        minPromoQty: normalizedMinQty,
        promoTotalPrice: promoTotal,
        promoLabelRo: promoLabel,
        promoLabelRu: promoLabel,
        promoLabelEn: promoLabel,
        validUntil: '',
        source: editPriceType === 'fixed' ? 'Admin (Fix)' : 'Admin (Est.)',
        updatedAt: serverTimestamp(),
      });
      await invalidateCacheWithAdminToken(user);
      flash('Preț salvat cu succes.');
    } catch (err) {
      setError((err as Error)?.message || 'Error saving offer');
      handleFirestoreError(err, OperationType.WRITE, `catalog_offers/${offerId}`);
    }
  };

  const handleFindAutoPhoto = async () => {
    const q = (newNameRo || newNameEn || newNameRu).trim();
    if (q.length < 2) return;
    setFindingPhoto(true);
    setError(null);
    try {
      const resp = await fetch(`/api/live-deals?q=${encodeURIComponent(q)}&city=${city}&lang=${lang}`);
      const data = await resp.json().catch(() => ({}));
      const first = Array.isArray(data?.results)
        ? data.results.find((r: { imageUrl?: string }) => typeof r?.imageUrl === 'string' && r.imageUrl.startsWith('https://'))
        : null;
      if (first?.imageUrl) {
        setNewImageUrl(first.imageUrl);
        flash(t(lang, 'importPhotoHint'));
      } else {
        setError(t(lang, 'photoNotFound'));
      }
    } catch {
      setError(t(lang, 'photoNotFound'));
    } finally {
      setFindingPhoto(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user || !newNameRo.trim()) return;
    const slug =
      newNameRo
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 60) +
      '_' +
      Math.floor(Math.random() * 1000);

    const safeImg = newImageUrl.trim().startsWith('https://') ? newImageUrl.trim().slice(0, 1024) : '';

    try {
      await setDoc(doc(db, 'catalog_products', slug), {
        id: slug,
        nameRo: newNameRo.trim().slice(0, 140),
        nameRu: (newNameRu.trim() || newNameRo.trim()).slice(0, 140),
        nameEn: (newNameEn.trim() || newNameRo.trim()).slice(0, 140),
        category: newCat,
        unit: newUnit.trim().slice(0, 40) || '1 buc',
        brand: '',
        imageUrl: safeImg,
        accent: '#047857',
        searchKeywords: `${newNameRo} ${newNameRu} ${newNameEn}`.toLowerCase().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setEditProdId(slug);
      setNewNameRo('');
      setNewNameRu('');
      setNewNameEn('');
      setNewImageUrl('');
      await invalidateCacheWithAdminToken(user);
      flash('Produs nou adăugat.');
    } catch (err) {
      setError((err as Error)?.message || 'Error adding product');
      handleFirestoreError(err, OperationType.WRITE, `catalog_products/${slug}`);
    }
  };

  return (
    <ModalDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        <>
          <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" strokeWidth={1.75} />
          <span>{t(lang, 'adminModalTitle')}</span>
        </>
      }
      description={
        user ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{user.email}</span>
            {isAdmin && (
              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                Admin
              </span>
            )}
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex items-center gap-1 underline hover:text-slate-900 dark:hover:text-slate-100"
            >
              <LogOut className="h-3 w-3" /> {t(lang, 'signOut')}
            </button>
          </span>
        ) : undefined
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {toast && (
          <div className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">
            {toast}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {!user ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-900/40">
            <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
              {t(lang, 'signInPrompt')}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <LogIn className="h-4 w-4" />
                {t(lang, 'signInGoogle')}
              </button>
              {showBrowserFallback && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700"
                >
                  <ExternalLink className="h-4 w-4" />
                  {t(lang, 'openInBrowserToSignIn')}
                </a>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTab('proposals')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === 'proposals'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {isAdmin ? t(lang, 'tabProposals') : t(lang, 'tabMyProposals')} (
                {proposals.filter((p) => p.status === 'pending').length})
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setTab('edit')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    tab === 'edit'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {t(lang, 'tabEditPrices')}
                </button>
              )}
            </div>

            {tab === 'proposals' && (
              <div className="space-y-2.5">
                {proposals.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">{t(lang, 'noProposals')}</p>
                ) : (
                  proposals.map((p) => {
                    const isNationwide = p.offerId === `${p.productId}__${p.chainId}__all`;
                    const canonicalProd = products.find((pr) => pr.id === p.productId);
                    const canonicalChain = getChainById(p.chainId);
                    return (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {canonicalProd && (
                            <ProductThumb
                              src={canonicalProd.imageUrl}
                              productId={canonicalProd.id}
                              alt={getProductName(canonicalProd, lang)}
                              size="sm"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold">
                                {canonicalProd ? getProductName(canonicalProd, lang) : p.productName}
                              </span>
                              <StoreBadge chainId={canonicalChain.id} size="xs" />
                              <span className="text-[11px] text-slate-500">
                                {isNationwide ? 'Bălți + Chișinău' : p.city === 'chisinau' ? 'Chișinău' : 'Bălți'}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  p.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                                    : p.status === 'rejected'
                                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                                }`}
                              >
                                {p.status === 'approved'
                                  ? t(lang, 'statusApproved')
                                  : p.status === 'rejected'
                                    ? t(lang, 'statusRejected')
                                    : t(lang, 'statusPending')}
                              </span>
                            </div>
                            <div className="mt-1 text-xs tabular-nums">
                              <span className="text-slate-400 line-through">
                                {p.currentPrice.toFixed(2)} {t(lang, 'currencyShort')}
                              </span>
                              <span className="mx-1.5 text-slate-400">→</span>
                              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                {p.proposedPrice.toFixed(2)} {t(lang, 'currencyShort')}
                              </span>
                              <span className="ml-2 text-slate-500">({p.submitterName})</span>
                            </div>
                            {p.note && (
                              <div className="mt-0.5 text-xs italic text-slate-500 dark:text-slate-400">
                                {p.note}
                              </div>
                            )}
                          </div>
                        </div>

                        {isAdmin && p.status === 'pending' && (
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleApprove(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              <Check className="h-3.5 w-3.5" /> {t(lang, 'approveBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReject(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              <XCircle className="h-3.5 w-3.5" /> {t(lang, 'rejectBtn')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'edit' && isAdmin && (
              <div className="space-y-5">
                <form
                  onSubmit={handleSaveOffer}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h3 className="text-sm font-semibold">{t(lang, 'addEditOfferTitle')}</h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={editProdId}
                      onChange={(e) => setEditProdId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {products.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {getProductName(pr, lang)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editChainId}
                      onChange={(e) => setEditChainId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {STORE_CHAINS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value as 'all' | 'balti' | 'chisinau')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="all">Bălți + Chișinău</option>
                      <option value="balti">Bălți</option>
                      <option value="chisinau">Chișinău</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      required
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      placeholder="Preț 1 buc"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={editPriceType}
                      onChange={(e) => setEditPriceType(e.target.value as 'fixed' | 'approx')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="fixed">{t(lang, 'priceFixed')}</option>
                      <option value="approx">{t(lang, 'priceApprox')}</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      value={editMinQty}
                      onChange={(e) => setEditMinQty(e.target.value)}
                      placeholder={t(lang, 'minPromoQtyLabel')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editPromoTotal}
                      onChange={(e) => setEditPromoTotal(e.target.value)}
                      placeholder={t(lang, 'promoTotalPriceLabel')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    {t(lang, 'saveOfferBtn')}
                  </button>
                </form>

                <form
                  onSubmit={handleAddProduct}
                  className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                    <PlusCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    {t(lang, 'addProductTitle')}
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={newNameRo}
                      onChange={(e) => setNewNameRo(e.target.value)}
                      placeholder={t(lang, 'productNameRo')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newNameRu}
                      onChange={(e) => setNewNameRu(e.target.value)}
                      placeholder={t(lang, 'productNameRu')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newNameEn}
                      onChange={(e) => setNewNameEn(e.target.value)}
                      placeholder={t(lang, 'productNameEn')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <select
                      value={newCat}
                      onChange={(e) => setNewCat(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {PRODUCT_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'ru' ? c.ru : lang === 'en' ? c.en : c.ro}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      placeholder={t(lang, 'unitLabel')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {newImageUrl && <ProductThumb src={newImageUrl} alt={newNameRo || 'Preview'} size="sm" />}
                    <input
                      type="url"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder={t(lang, 'productImageUrl')}
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={findingPhoto || !newNameRo.trim()}
                      onClick={() => void handleFindAutoPhoto()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold hover:border-emerald-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {findingPhoto ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                      )}
                      {t(lang, 'findPhotoAuto')}
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    {t(lang, 'saveProductBtn')}
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    </ModalDialog>
  );
}
