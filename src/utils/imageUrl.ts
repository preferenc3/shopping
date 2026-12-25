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

export function toProxiedImageUrl(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.startsWith('/api/img?')) return s;
  try {
    const parsed = new URL(s);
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
    return '';
  }
  return s;
}
