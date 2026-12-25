import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { toProxiedImageUrl } from '../../utils/imageUrl';

interface ProductThumbProps {
  src?: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'card';
  className?: string;
}

export function ProductThumb({ src, alt, size = 'card', className = '' }: ProductThumbProps) {
  const [stage, setStage] = useState<'proxy' | 'direct' | 'failed'>('proxy');
  useEffect(() => {
    setStage('proxy');
  }, [src]);

  const raw = (src || '').trim();
  const isAllowedFormat = raw.startsWith('https://') || raw.startsWith('/api/img?');
  const proxied = isAllowedFormat ? toProxiedImageUrl(raw) : '';
  const activeSrc = stage === 'proxy' ? proxied : stage === 'direct' ? raw : '';
  const valid = Boolean(activeSrc) && stage !== 'failed';

  const handleError = () => {
    if (stage === 'proxy' && proxied !== raw && raw.startsWith('https://')) {
      setStage('direct');
    } else {
      setStage('failed');
    }
  };

  if (size === 'card') {
    return (
      <div
        className={`relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-slate-700/70 ${className}`}
      >
        {valid ? (
          <img
            src={activeSrc}
            alt={alt}
            loading="eager"
            decoding="async"
            referrerPolicy={stage === 'direct' ? 'no-referrer' : undefined}
            onError={handleError}
            className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 text-slate-300">
            <Package className="h-8 w-8" strokeWidth={1.5} />
          </div>
        )}
      </div>
    );
  }

  const dims =
    size === 'xs' ? 'h-8 w-8 rounded-lg p-0.5' : size === 'sm' ? 'h-10 w-10 rounded-lg p-1' : 'h-14 w-14 rounded-xl p-1.5';

  return (
    <div
      className={`shrink-0 flex items-center justify-center overflow-hidden border border-slate-200/80 bg-white ${dims} ${className}`}
    >
      {valid ? (
        <img
          src={activeSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy={stage === 'direct' ? 'no-referrer' : undefined}
          onError={handleError}
          className="h-full w-full object-contain"
        />
      ) : (
        <Package className="h-4 w-4 text-slate-300" strokeWidth={1.5} />
      )}
    </div>
  );
}
