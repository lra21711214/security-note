import { productSlug } from './slugs.mjs';

export function sitePath(path = '') {
  return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
}

export function advisoryPath(id: string) {
  return sitePath(`vulnerabilities/${id.toLowerCase()}/`);
}

export function productPath(name: string) {
  return sitePath(`products/${productSlug(name)}/`);
}

export { productSlug };
