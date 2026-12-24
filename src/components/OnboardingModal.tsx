import React from 'react';
import { Check, MapPin } from 'lucide-react';
import { STORE_CHAINS } from '../data/chains.js';
import { t } from '../i18n/translations';
import { ModalDialog } from './ui/ModalDialog';
import { StoreBadge } from './ui/StoreBadge';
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
    <ModalDialog
      open
      onOpenChange={(open) => {
        if (!open) onStart();
      }}
      title={t(lang, 'appName')}
      description={t(lang, 'welcomeCardPrompt')}
      maxWidthClass="max-w-lg"
      footer={
        <button
          type="button"
          onClick={onStart}
          className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          {t(lang, 'startShoppingBtn')}
        </button>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          {(['balti', 'chisinau'] as CityId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => onSelectCity(cid)}
              className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold transition ${
                city === cid
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/35 dark:text-emerald-200'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300'
              }`}
            >
              <MapPin className="h-4 w-4" strokeWidth={1.75} />
              {cid === 'balti' ? t(lang, 'cityBalti') : t(lang, 'cityChisinau')}
            </button>
          ))}
        </div>

        <div>
          <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t(lang, 'cardsBtn')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {cardChains.map((c) => {
              const active = ownedCards.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onToggleCard(c.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <StoreBadge chainId={c.id} size="sm" />
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-500'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {active && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
