import React, { useRef, useState } from 'react';
import { X, Upload, Trash2, Maximize2, Check, CreditCard } from 'lucide-react';
import { STORE_CHAINS } from '../data/chains.js';
import { compressImageFile, saveCardImage, deleteCardImage } from '../storage/localDb';
import { t } from '../i18n/translations';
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
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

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
      setUploadError('Imaginea nu a putut fi procesată. Încearcă un fișier JPG/PNG.');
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
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-4 text-slate-900">
        <div className="mb-4 flex w-full max-w-md items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-lg">
            <span>{chain?.emoji}</span>
            <span>{chain?.name}</span>
          </div>
          <button
            type="button"
            onClick={() => setFullscreenChainId(null)}
            className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100"
          >
            {t(lang, 'closeLabel')}
          </button>
        </div>
        <div className="flex w-full max-w-md flex-1 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-inner">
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <CreditCard className="h-5 w-5 text-emerald-600" />
              {t(lang, 'cardsModalTitle')}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t(lang, 'cardsModalDesc')}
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

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {uploadError && (
            <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {uploadError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cardChains.map((chain) => {
              const checked = ownedCards.includes(chain.id);
              const img = cardImages[chain.id];
              const cardTitle =
                lang === 'ru' ? chain.cardNameRu : lang === 'en' ? chain.cardNameEn : chain.cardNameRo;

              return (
                <div
                  key={chain.id}
                  className={`rounded-xl border p-3 transition ${
                    checked
                      ? 'border-emerald-500 bg-emerald-50/50 dark:border-emerald-500/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleCard(chain.id)}
                      className="flex flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          checked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="text-base">{chain.emoji}</span>
                      <span className="font-semibold text-sm">{cardTitle}</span>
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      ref={(el) => {
                        fileRefs.current[chain.id] = el;
                      }}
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
                          className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          {t(lang, 'viewQrFullscreen')}
                        </button>
                        <button
                          type="button"
                          onClick={() => fileRefs.current[chain.id]?.click()}
                          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
                        >
                          {t(lang, 'replaceQr')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemove(chain.id)}
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title={t(lang, 'removeQr')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileRefs.current[chain.id]?.click()}
                        className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {t(lang, 'uploadQr')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {t(lang, 'doneLabel')}
          </button>
        </div>
      </div>
    </div>
  );
}
