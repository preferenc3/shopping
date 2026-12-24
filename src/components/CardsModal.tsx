import React, { useState } from 'react';
import {
  X,
  Upload,
  Trash2,
  Maximize2,
  Check,
  CreditCard,
} from 'lucide-react';
import { STORE_CHAINS } from '../data/chains.js';
import { compressImageFile, saveCardImage, deleteCardImage } from '../storage/localDb';
import { t } from '../i18n/translations';
import { ModalDialog } from './ui/ModalDialog';
import { StoreBadge } from './ui/StoreBadge';
import type { Language } from '../types';

interface CardsModalProps {
  lang: Language;
  ownedCards: string[];
  cardImages: Record<string, string>;
  onToggleCard: (chainId: string) => void;
  onCardImagesChange: (next: Record<string, string>) => void;
  onClose: () => void;
  initialViewChainId?: string | null;
}

export function CardsModal({
  lang,
  ownedCards,
  cardImages,
  onToggleCard,
  onCardImagesChange,
  onClose,
  initialViewChainId = null,
}: CardsModalProps) {
  const [fullscreenChainId, setFullscreenChainId] = useState<string | null>(initialViewChainId);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const cardChains = STORE_CHAINS.filter((c) => c.hasCard);

  const handleUpload = async (chainId: string, file?: File) => {
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressImageFile(file, 1000);
      await saveCardImage(chainId, dataUrl);
      onCardImagesChange({ ...cardImages, [chainId]: dataUrl });
      if (!ownedCards.includes(chainId)) onToggleCard(chainId);
    } catch {
      setUploadError('Imaginea nu a putut fi procesată. Încearcă un fișier JPG sau PNG.');
    }
  };

  const handleRemove = async (chainId: string) => {
    await deleteCardImage(chainId);
    const next = { ...cardImages };
    delete next[chainId];
    onCardImagesChange(next);
  };

  if (fullscreenChainId && cardImages[fullscreenChainId]) {
    const chain = cardChains.find((c) => c.id === fullscreenChainId);
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-5 text-slate-900">
        <div className="mb-4 flex w-full max-w-md items-center justify-between">
          {chain && <StoreBadge chainId={chain.id} size="md" />}
          <button
            type="button"
            onClick={() => setFullscreenChainId(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
            {t(lang, 'closeLabel')}
          </button>
        </div>
        <div className="flex w-full max-w-md flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <img
            src={cardImages[fullscreenChainId]}
            alt={chain?.name || 'QR Card'}
            className="max-h-[75vh] w-full object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        <>
          <CreditCard className="h-5 w-5 text-emerald-700 dark:text-emerald-400" strokeWidth={1.75} />
          <span>{t(lang, 'cardsModalTitle')}</span>
        </>
      }
      description={t(lang, 'cardsModalDesc')}
      maxWidthClass="max-w-2xl"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          {t(lang, 'doneLabel')}
        </button>
      }
    >
      <div className="space-y-3">
        {uploadError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {uploadError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cardChains.map((chain) => {
            const checked = ownedCards.includes(chain.id);
            const img = cardImages[chain.id];
            const inputId = `qr-upload-${chain.id}`;
            const cardTitle =
              lang === 'ru' ? chain.cardNameRu : lang === 'en' ? chain.cardNameEn : chain.cardNameRo;

            return (
              <div
                key={chain.id}
                className={`rounded-xl border p-3.5 transition ${
                  checked
                    ? 'border-emerald-600/60 bg-emerald-50/40 dark:border-emerald-500/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleCard(chain.id)}
                    className="flex flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition ${
                        checked
                          ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-500'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                    <StoreBadge chainId={chain.id} size="md" showName={false} />
                    <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {cardTitle}
                    </span>
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 pl-7">
                  <input
                    id={inputId}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleUpload(chain.id, f);
                      e.target.value = '';
                    }}
                  />

                  {img ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setFullscreenChainId(chain.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        {t(lang, 'viewQrFullscreen')}
                      </button>
                      <label
                        htmlFor={inputId}
                        className="cursor-pointer rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {t(lang, 'replaceQr')}
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleRemove(chain.id)}
                        className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        aria-label={t(lang, 'removeQr')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <label
                      htmlFor={inputId}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-emerald-500"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {t(lang, 'uploadQr')}
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
}
