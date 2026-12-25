import React, { useEffect, useState } from 'react';
import { getChainById } from '../../data/chains.js';
import {
  SELF_HOSTED_ORIGIN,
  toCloudRunFallbackUrl,
  toLocalOrProxiedImageUrl,
} from '../../utils/imageUrl';

interface StoreBadgeProps {
  chainId: string;
  size?: 'xs' | 'sm' | 'md';
  showName?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-4 w-4 text-[8px]',
  sm: 'h-5 w-5 text-[9px]',
  md: 'h-7 w-7 text-[10px]',
};

export function StoreBadge({ chainId, size = 'sm', showName = true, className = '' }: StoreBadgeProps) {
  const chain = getChainById(chainId);
  const [stage, setStage] = useState<'primary' | 'fallback' | 'failed'>('primary');
  useEffect(() => {
    setStage('primary');
  }, [chain.logoUrl]);

  const initials = chain.name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const primarySrc = toLocalOrProxiedImageUrl(chain.logoUrl);
  const fallbackSrc = toCloudRunFallbackUrl(chain.logoUrl);
  const activeSrc = stage === 'primary' ? primarySrc : stage === 'fallback' ? fallbackSrc : '';
  const hasLogo = Boolean(activeSrc) && stage !== 'failed';
  const referrerPolicy =
    stage === 'fallback' && !fallbackSrc.startsWith(SELF_HOSTED_ORIGIN) ? 'no-referrer' : undefined;

  const handleError = () => {
    if (stage === 'primary' && fallbackSrc && fallbackSrc !== primarySrc) {
      setStage('fallback');
    } else {
      setStage('failed');
    }
  };

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      {hasLogo ? (
        <span
          className={`${SIZE_MAP[size]} shrink-0 overflow-hidden rounded-md border border-slate-200 bg-white flex items-center justify-center`}
        >
          <img
            src={activeSrc}
            alt={chain.name}
            loading="lazy"
            decoding="async"
            referrerPolicy={referrerPolicy}
            onError={handleError}
            className="h-full w-full object-contain p-[1px]"
          />
        </span>
      ) : (
        <span
          className={`${SIZE_MAP[size]} shrink-0 rounded-md font-bold text-white flex items-center justify-center tracking-tight`}
          style={{ backgroundColor: chain.color }}
        >
          {initials}
        </span>
      )}
      {showName && (
        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
          {chain.name}
        </span>
      )}
    </span>
  );
}
