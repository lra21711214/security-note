import type { APIRoute } from 'astro';
import { loadCatalog } from '../lib/catalog.mjs';
import {
  cvssSeverityClass,
  displayDate,
  displayTime,
  exploitStatus,
  fixedSummary,
  fixLabels,
  fixStatus,
} from '../lib/presentation';
import { classifyCategory } from '../lib/taxonomy';
import { advisoryPath } from '../lib/urls';

export type AdvisoryIndexItem = {
  id: string;
  title: string;
  product: string;
  url: string;
  state: string;
  cvss: number | null;
  cvssVersion: string | null;
  cvssClass: string;
  exploit: string;
  fix: string;
  fixLabel: string;
  fixedText: string | null;
  relatedCves: string[];
  category: string;
  addedAt: string;
  updatedAt: string;
  addedDay: string;
  updatedDay: string;
  updatedTime: string | null;
  cvePublishedAt: string | null;
  cvePublishedDay: string | null;
  demo: boolean;
  search: string;
};

export const GET: APIRoute = () => {
  const advisories = loadCatalog().filter((item) => item.listed);
  const rows: AdvisoryIndexItem[] = advisories
    .map((item) => {
      const historyTimes = Array.isArray(item.history)
        ? item.history.map((entry) => entry.at).filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b))
        : [];
      const addedAt = item.publishedAt ?? historyTimes[0] ?? item.updatedAt;
      const category = classifyCategory(item.product, item.title);
      const exploit = exploitStatus(item);
      const fix = fixStatus(item);
      const relatedCves = Array.isArray(item.relatedCves) ? item.relatedCves : [];
      const extraDistTokens = new Set<string>();
      for (const dist of item.visible ?? []) {
        if (dist.provider) extraDistTokens.add(dist.provider);
        if (dist.package) extraDistTokens.add(dist.package);
      }
      // Keep only fields not already duplicated in id/relatedCves/product/title or client taxonomy aliases.
      const rawSearch = [item.summary, ...extraDistTokens]
        .filter(Boolean)
        .join(' ')
        .normalize('NFKC')
        .toLowerCase();

      return {
        id: item.id,
        title: item.title,
        product: item.product,
        url: advisoryPath(item.id),
        state: item.state,
        cvss: item.cvss ?? null,
        cvssVersion: item.cvssVersion ?? null,
        cvssClass: cvssSeverityClass(item.cvss ?? null),
        exploit,
        fix,
        fixLabel: fixLabels[fix],
        fixedText: fixedSummary(item),
        relatedCves,
        category: category.id,
        addedAt,
        updatedAt: item.updatedAt,
        addedDay: displayDate(addedAt),
        updatedDay: displayDate(item.updatedAt),
        updatedTime: displayTime(item.updatedAt),
        cvePublishedAt: item.cvePublishedAt ?? null,
        cvePublishedDay: item.cvePublishedAt ? displayDate(item.cvePublishedAt) : null,
        demo: Boolean(item.demo),
        search: rawSearch,
      };
    })
    .sort(
      (a, b) =>
        Date.parse(b.addedAt) - Date.parse(a.addedAt) ||
        Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
        a.id.localeCompare(b.id),
    );

  return new Response(JSON.stringify(rows), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
