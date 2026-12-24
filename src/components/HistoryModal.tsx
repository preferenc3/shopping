import React from 'react';
import { History, Trash2, TrendingDown, TrendingUp, Fuel, ArrowRight } from 'lucide-react';
import { t } from '../i18n/translations';
import { ModalDialog } from './ui/ModalDialog';
import type { Language, PurchaseHistoryEntry } from '../types';

interface HistoryModalProps {
  lang: Language;
  entries: PurchaseHistoryEntry[];
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function HistoryModal({ lang, entries, onDelete, onClose }: HistoryModalProps) {
  const cur = t(lang, 'currencyShort');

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
    <ModalDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        <>
          <History className="h-5 w-5 text-emerald-700 dark:text-emerald-400" strokeWidth={1.75} />
          <span>{t(lang, 'historyModalTitle')}</span>
        </>
      }
      description={t(lang, 'historyModalDesc')}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {trendMap.size > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t(lang, 'priceCompareLabel')}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Array.from(trendMap.values()).slice(0, 6).map((tr, i) => {
                const diff = tr.latest - tr.prev;
                return (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#131816]"
                  >
                    <span className="truncate pr-2 font-medium">{tr.name}</span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 font-semibold tabular-nums ${
                        diff < 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : diff > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {diff < 0 ? (
                        <TrendingDown className="h-3.5 w-3.5" />
                      ) : diff > 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : null}
                      {tr.latest.toFixed(2)} ({diff > 0 ? '+' : ''}
                      {diff.toFixed(2)})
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
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1 text-sm font-semibold">
                    {entry.stores.map((s, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && <ArrowRight className="h-3 w-3 text-slate-400" />}
                        <span>{s}</span>
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {new Date(entry.savedAt).toLocaleString(
                      lang === 'ru' ? 'ru-MD' : lang === 'en' ? 'en-GB' : 'ro-MD'
                    )}{' '}
                    · {entry.city === 'chisinau' ? t(lang, 'cityChisinau') : t(lang, 'cityBalti')} ·{' '}
                    {entry.distanceKm.toFixed(1)} {t(lang, 'kmUnit')}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right tabular-nums">
                    <div className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {entry.totalCost.toFixed(2)} {cur}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <span>{entry.goodsTotal.toFixed(2)}</span>
                      <span>+</span>
                      <Fuel className="h-3 w-3" />
                      <span>{entry.fuelCost.toFixed(2)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(entry.id)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    aria-label={t(lang, 'deleteEntry')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                {entry.items.map((it, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 tabular-nums dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {it.name} x{it.qty} · {it.totalPrice.toFixed(2)} {cur}
                  </span>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </ModalDialog>
  );
}
