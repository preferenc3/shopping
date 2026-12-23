import React from 'react';
import { X, History, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { t } from '../i18n/translations';
import type { Language, PurchaseHistoryEntry } from '../types';

interface HistoryModalProps {
  lang: Language;
  entries: PurchaseHistoryEntry[];
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function HistoryModal({ lang, entries, onDelete, onClose }: HistoryModalProps) {
  const cur = t(lang, 'currencyShort');

  // Build quick per-product price trend map comparing newest vs previous entry
  const trendMap = new Map<string, { name: string; latest: number; prev: number; store: string }>();
  const seenByProduct = new Map<string, { price: number; store: string; name: string }[]>();
  for (const entry of entries) {
    for (const it of entry.items) {
      const arr = seenByProduct.get(it.productId) || [];
      arr.push({ price: it.unitPrice, store: it.storeName, name: it.name });
      seenByProduct.set(it.productId, arr);
    }
  }
  for (const [pid, arr] of seenByProduct.entries()) {
    if (arr.length >= 2) {
      trendMap.set(pid, { name: arr[0].name, latest: arr[0].price, prev: arr[1].price, store: arr[0].store });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <History className="h-5 w-5 text-emerald-600" />
              {t(lang, 'historyModalTitle')}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t(lang, 'historyModalDesc')}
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {trendMap.size > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t(lang, 'priceCompareLabel')}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Array.from(trendMap.values()).slice(0, 6).map((tr, i) => {
                  const diff = tr.latest - tr.prev;
                  return (
                    <div key={i} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs shadow-xs dark:bg-slate-900">
                      <span className="truncate font-medium pr-2">{tr.name}</span>
                      <span className={`flex shrink-0 items-center gap-1 font-bold ${diff < 0 ? 'text-emerald-600' : diff > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                        {diff < 0 ? <TrendingDown className="h-3.5 w-3.5" /> : diff > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : null}
                        {tr.latest.toFixed(2)} ({diff > 0 ? '+' : ''}{diff.toFixed(2)})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {entries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t(lang, 'historyEmpty')}
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-700 dark:bg-slate-800/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">
                      {entry.stores.join(' → ')}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {new Date(entry.savedAt).toLocaleString(lang === 'ru' ? 'ru-MD' : lang === 'en' ? 'en-GB' : 'ro-MD')} ·{' '}
                      {entry.city === 'chisinau' ? t(lang, 'cityChisinau') : t(lang, 'cityBalti')} ·{' '}
                      {entry.distanceKm.toFixed(1)} {t(lang, 'kmUnit')}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                        {entry.totalCost.toFixed(2)} {cur}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {entry.goodsTotal.toFixed(2)} + {entry.fuelCost.toFixed(2)} ⛽
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(entry.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      title={t(lang, 'deleteEntry')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700/60">
                  {entry.items.map((it, idx) => (
                    <span
                      key={idx}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {it.name} ×{it.qty} · {it.totalPrice.toFixed(2)} {cur}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
