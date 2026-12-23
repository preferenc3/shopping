import React from 'react';
import { Check, MapPin } from 'lucide-react';
import { STORE_CHAINS } from '../data/chains.js';
import { t } from '../i18n/translations';
import type { CityId, Language } from '../types';

interface OnboardingModalProps {
  lang: Language;
  city: CityId;
  ownedCards: string[];
  onSelectCity: (city: CityId) => void;
  onToggleCard: (chainId: string) => void;
  onStart: () => void;
}

export function OnboardingModal({
  lang,
  city,
  ownedCards,
  onSelectCity,
  onToggleCard,
  onStart,
}: OnboardingModalProps) {
  const cardChains = STORE_CHAINS.filter((c) => c.hasCard && c.cities.includes(city));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-2xl text-white shadow-md">
            🛒
          </div>
          <h2 className="text-xl font-extrabold">{t(lang, 'appName')}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t(lang, 'welcomeCardPrompt')}
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3">
          {(['balti', 'chisinau'] as CityId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => onSelectCity(cid)}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 py-3 text-sm font-bold transition ${
                city === cid
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <MapPin className="h-4 w-4" />
              {cid === 'balti' ? t(lang, 'cityBalti') : t(lang, 'cityChisinau')}
            </button>
          ))}
        </div>

        <div className="mb-5">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t(lang, 'cardsBtn')}
          </div>
          <div className="flex flex-wrap gap-2">
            {cardChains.map((c) => {
              const active = ownedCards.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onToggleCard(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {active ? <Check className="h-3.5 w-3.5" /> : <span>{c.emoji}</span>}
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-700"
        >
          {t(lang, 'startShoppingBtn')}
        </button>
      </div>
    </div>
  );
}
