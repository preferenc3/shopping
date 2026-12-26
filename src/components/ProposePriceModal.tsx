import React, { useState } from 'react';
import { Send, LogIn, ExternalLink } from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup, type User } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, ensureLocalhostAuthOrigin, handleFirestoreError, OperationType } from '../firebase';
import { STORE_CHAINS, getChainById } from '../data/chains.js';
import { getProductName, t } from '../i18n/translations';
import { ModalDialog } from './ui/ModalDialog';
import { ProductThumb } from './ui/ProductThumb';
import { StoreBadge } from './ui/StoreBadge';
import type { CatalogOffer, CatalogProduct, CityId, Language } from '../types';

interface ProposePriceModalProps {
  lang: Language;
  city: CityId;
  user: User | null;
  product: CatalogProduct;
  offers: CatalogOffer[];
  defaultChainId?: string;
  onSubmitted: () => void;
  onClose: () => void;
}

export function ProposePriceModal({
  lang,
  city,
  user,
  product,
  offers,
  defaultChainId,
  onSubmitted,
  onClose,
}: ProposePriceModalProps) {
  const availableChains = STORE_CHAINS.filter((c) => c.cities.includes(city));
  const initialChainId = defaultChainId || offers[0]?.chainId || availableChains[0]?.id || 'local';
  const [chainId, setChainId] = useState(initialChainId);
  const matchedOffer = offers.find(
    (o) => o.chainId === chainId && (o.city === 'all' || o.city === city)
  );
  const currentPrice = matchedOffer?.unitPrice ?? 0;

  const [proposedPrice, setProposedPrice] = useState(
    currentPrice > 0 ? currentPrice.toFixed(2) : ''
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showBrowserFallback, setShowBrowserFallback] = useState(
    typeof window !== 'undefined' && window.self !== window.top
  );

  const handleChainChange = (nextChainId: string) => {
    setChainId(nextChainId);
    const nextOffer = offers.find(
      (o) => o.chainId === nextChainId && (o.city === 'all' || o.city === city)
    );
    if (nextOffer) setProposedPrice(nextOffer.unitPrice.toFixed(2));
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numPrice = Number(proposedPrice.replace(',', '.'));
    if (!Number.isFinite(numPrice) || numPrice <= 0 || numPrice > 50000) {
      setError('Introdu un preț valid în lei.');
      return;
    }

    setSubmitting(true);
    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        if (ensureLocalhostAuthOrigin()) return;
        const cred = await signInWithPopup(auth, new GoogleAuthProvider());
        currentUser = cred.user;
      }
      if (!currentUser) {
        setSubmitting(false);
        return;
      }

      const cityOfferId = `${product.id}__${chainId}__${city}`;
      const allOfferId = `${product.id}__${chainId}__all`;
      let targetOfferId = cityOfferId;
      let liveCurrentPrice = 0;

      const citySnap = await getDoc(doc(db, 'catalog_offers', cityOfferId));
      if (citySnap.exists()) {
        targetOfferId = cityOfferId;
        liveCurrentPrice = Number(citySnap.data()?.unitPrice ?? 0);
      } else {
        const allSnap = await getDoc(doc(db, 'catalog_offers', allOfferId));
        if (allSnap.exists()) {
          targetOfferId = allOfferId;
          liveCurrentPrice = Number(allSnap.data()?.unitPrice ?? 0);
        }
      }

      const roundedProposed = Math.round(numPrice * 100) / 100;
      if (roundedProposed === liveCurrentPrice) {
        setError('Prețul propus este identic cu cel curent.');
        setSubmitting(false);
        return;
      }

      const tokenRes = await currentUser.getIdTokenResult();
      const rawName = typeof tokenRes.claims.name === 'string' ? tokenRes.claims.name : '';
      const rawEmail =
        tokenRes.claims.email_verified === true && typeof tokenRes.claims.email === 'string'
          ? tokenRes.claims.email
          : '';
      const submitterName =
        rawName && rawName.trim().length > 0 && rawName.length <= 120
          ? rawName
          : rawEmail && rawEmail.trim().length > 0 && rawEmail.length <= 120
            ? rawEmail
            : 'Utilizator';

      const chain = getChainById(chainId);
      const proposalData = {
        submitterId: currentUser.uid,
        submitterName,
        city,
        chainId,
        storeName: chain.name,
        productId: product.id,
        productName: product.nameRo,
        currentPrice: liveCurrentPrice,
        proposedPrice: roundedProposed,
        offerId: targetOfferId,
        note: note.trim().slice(0, 300),
        status: 'pending',
        reviewedBy: '',
        createdAt: serverTimestamp(),
      };

      try {
        await addDoc(collection(db, 'price_proposals'), proposalData);
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, 'price_proposals');
      }
      onSubmitted();
      onClose();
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
      setError((err as Error)?.message || 'Eroare la trimitere.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(lang, 'proposeModalTitle')}
      description={t(lang, 'proposeModalDesc')}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
          <ProductThumb src={product.imageUrl} productId={product.id} alt={getProductName(product, lang)} size="md" />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{getProductName(product, lang)}</div>
            <div className="text-xs text-slate-500">
              {product.brand ? `${product.brand} · ` : ''}
              {product.unit}
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>{t(lang, 'storeLabel')}</span>
            <StoreBadge chainId={chainId} size="xs" />
          </label>
          <select
            value={chainId}
            onChange={(e) => handleChainChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {availableChains.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'currentPriceLabel')}
            </label>
            <div className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600 tabular-nums dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
              {currentPrice > 0 ? `${currentPrice.toFixed(2)} ${t(lang, 'currencyShort')}` : '—'}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'newPriceLabel')}
            </label>
            <input
              type="number"
              step="0.01"
              min="0.1"
              required
              value={proposedPrice}
              onChange={(e) => setProposedPrice(e.target.value)}
              placeholder="8.00"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            {t(lang, 'noteLabel')}
          </label>
          <input
            type="text"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(lang, 'notePlaceholder')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        {!user && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            <p className="mb-2">{t(lang, 'signInPrompt')}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
              >
                <LogIn className="h-3.5 w-3.5" />
                {t(lang, 'signInGoogle')}
              </button>
              {showBrowserFallback && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold dark:border-slate-700"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t(lang, 'openInBrowserToSignIn')}
                </a>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t(lang, 'closeLabel')}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <Send className="h-4 w-4" />
            {t(lang, 'submitProposalBtn')}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
