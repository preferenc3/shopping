import React, { useState } from 'react';
import { X, Send, LogIn, ExternalLink } from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup, type User } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, ensureLocalhostAuthOrigin, handleFirestoreError, OperationType } from '../firebase';
import { STORE_CHAINS, getChainById } from '../data/chains.js';
import { getProductName, t } from '../i18n/translations';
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

      // Resolve exact live offer ID and currentPrice from Firestore so rules match atomically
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold">{t(lang, 'proposeModalTitle')}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t(lang, 'proposeModalDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <span className="text-3xl">{product.emoji}</span>
            <div>
              <div className="font-semibold text-sm">{getProductName(product, lang)}</div>
              <div className="text-xs text-slate-500">{product.unit}</div>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(lang, 'storeLabel')}
            </label>
            <select
              value={chainId}
              onChange={(e) => handleChainChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
            >
              {availableChains.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t(lang, 'currentPriceLabel')}
              </label>
              <div className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800"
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
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800"
            />
          </div>

          {!user && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100">
              <p className="mb-2">{t(lang, 'signInPrompt')}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-700"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {t(lang, 'signInGoogle')}
                </button>
                {showBrowserFallback && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-400 px-3 py-1.5 font-semibold text-sky-800 dark:text-sky-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {t(lang, 'openInBrowserToSignIn')}
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              {t(lang, 'closeLabel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {t(lang, 'submitProposalBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
