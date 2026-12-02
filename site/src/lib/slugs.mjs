export function productSlug(name) {
  const normalized = String(name ?? '').normalize('NFKC');
  const ascii = normalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii.length >= 2) return ascii;
  const bytes = new TextEncoder().encode(normalized);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  return `p-${hex || 'unknown'}`;
}
