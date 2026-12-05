export const WATCHLIST_STORAGE_KEY = 'security-note:watched-products';

export function loadWatchedProducts(): string[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim()))];
  } catch {
    return [];
  }
}

export function saveWatchedProducts(products: string[]): string[] {
  const unique = [...new Set(products.map((v) => v.trim()).filter(Boolean))];
  try {
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(unique));
  } catch {}
  return unique;
}

export function toggleWatchedProduct(name: string): { watched: boolean; list: string[] } {
  const target = name.trim();
  const current = loadWatchedProducts();
  const exists = current.includes(target);
  const next = exists ? current.filter((item) => item !== target) : [...current, target];
  const saved = saveWatchedProducts(next);
  return { watched: !exists, list: saved };
}
