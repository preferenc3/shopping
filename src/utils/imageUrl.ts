const ALLOWED_PROXY_HOSTS = new Set([
  'img1.zakaz.md',
  'img2.zakaz.md',
  'img3.zakaz.md',
  'jysk.md',
  'bucuria.md',
  'i.simpalsmedia.com',
  'cdn.mooldo.com',
  'images.openfoodfacts.org',
  'images.openfoodfacts.net',
]);

export const SELF_HOSTED_ORIGIN = 'https://cossmart-md-430021709180.europe-west2.run.app';

const SAFE_ID_RE = /^[A-Za-z0-9_-]+$/;

export function toLocalOrProxiedImageUrl(raw?: string, productId?: string): string {
  const s = (raw || '').trim();
  if (!s) {
    return productId && SAFE_ID_RE.test(productId) ? `/product-images/${productId}.jpg` : '';
  }
  if (s.startsWith('/product-images/') || s.startsWith('/store-logos/') || s.startsWith('/api/img?')) {
    return s;
  }
  try {
    const parsed = new URL(s);
    if (
      (parsed.origin === SELF_HOSTED_ORIGIN || parsed.origin === 'https://shoppingsmart.cloud.run') &&
      (parsed.pathname.startsWith('/product-images/') || parsed.pathname.startsWith('/store-logos/'))
    ) {
      return parsed.pathname;
    }
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port &&
      ALLOWED_PROXY_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return `/api/img?u=${encodeURIComponent(parsed.toString())}`;
    }
  } catch {
    return productId && SAFE_ID_RE.test(productId) ? `/product-images/${productId}.jpg` : '';
  }
  return s;
}

export function toCloudRunFallbackUrl(raw?: string, productId?: string): string {
  const s = (raw || '').trim();
  if (s.startsWith('/product-images/') || s.startsWith('/store-logos/')) {
    return `${SELF_HOSTED_ORIGIN}${s}`;
  }
  if (s.startsWith('https://')) {
    return s;
  }
  if (productId && SAFE_ID_RE.test(productId)) {
    return `${SELF_HOSTED_ORIGIN}/product-images/${productId}.jpg`;
  }
  return '';
}

export const toProxiedImageUrl = toLocalOrProxiedImageUrl;
