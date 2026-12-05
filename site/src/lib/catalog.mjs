import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv from 'ajv';

const root = resolve(process.cwd(), '..');
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'));

function checkVersionRanges(ranges, name) {
  const series = new Set();
  for (const row of ranges) {
    const parts = row.from.split('.');
    const branch = parts.slice(0, 2).join('.');
    const [major, minor, last] = row.until.split('.');
    const from = BigInt(parts[2]);
    const until = BigInt(last);
    const firstUnaffected = `${branch}.${until + BigInt(row.untilInclusive)}`;
    if (series.has(branch) || branch !== `${major}.${minor}` || from > until
        || (from === until && !row.untilInclusive)
        || (row.fixed !== null && row.fixed !== firstUnaffected)) {
      throw new Error(`${name}: invalid or duplicate version range for ${branch}`);
    }
    series.add(branch);
  }
}

const ajv = new Ajv({ allErrors: true, strictRequired: false });
const validateLegacy = ajv.compile(read('schemas/advisory.schema.json'));
const validateV2 = ajv.compile(read('schemas/advisory-v2.schema.json'));

const PROSE_FIELDS = new Set(['title', 'note', 'intro', 'reason', 'conditions']);
const PROSE_LIST_FIELDS = new Set(['steps', 'affected', 'unaffected']);

function assertMeaningfulProse(value, field, name) {
  const trimmed = value.trim();
  if (trimmed.length < 4 || !/[0-9A-Za-zぁ-んァ-ヶ一-龥々ー]/u.test(trimmed)) {
    throw new Error(`${name}: ${field} contains empty, punctuation-only, or overly short text`);
  }
}

function validateReferences(value, sources, name) {
  if (typeof value === 'string' && /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(value)) {
    throw new Error(`${name}: forbidden control character`);
  }
  if (value === null || typeof value !== 'object') return;
  for (const [field, child] of Object.entries(value)) {
    if (field === 'sourceIds' && child.some((id) => !sources.has(id))) {
      throw new Error(`${name}: unknown source ID`);
    }
    if (typeof child === 'string' && (PROSE_FIELDS.has(field) || (field === 'text' && 'sourceIds' in value))) {
      assertMeaningfulProse(child, field, name);
    }
    if (Array.isArray(child) && PROSE_LIST_FIELDS.has(field)) {
      for (const item of child) {
        if (typeof item === 'string') assertMeaningfulProse(item, field, name);
      }
    }
    if ((field === 'command' || (field === 'content' && 'label' in value))
        && child.split('\n').some((line) => /^\s*(?:[$>][ \t]|[0-9]+(?:[:|][ \t]+|[ \t]{2,}))/u.test(line))) {
      throw new Error(`${name}: shell prompt or line number in executable code`);
    }
    if (child !== null && ['at', 'checkedAt', 'cvePublishedAt', 'publishedAt', 'updatedAt'].includes(field)) {
      const date = new Date(`${child.slice(0, 10)}T00:00:00Z`);
      if (!Number.isFinite(Date.parse(child)) || !Number.isFinite(date.getTime())
          || date.toISOString().slice(0, 10) !== child.slice(0, 10)
          || Number(child.slice(11, 13)) > 23) {
        throw new Error(`${name}: invalid ${field} timestamp`);
      }
    }
    validateReferences(child, sources, name);
  }
}

function uniqueIds(rows, name, kind) {
  const ids = new Set(rows.map(({ id }) => id));
  if (ids.size !== rows.length) throw new Error(`${name}: duplicate ${kind} ID`);
  return ids;
}

function validateDistributionArticle(article, name, demo) {
  const sources = uniqueIds(article.sources, name, 'source');
  const routes = uniqueIds(article.distributions, name, 'distribution');
  validateReferences(article, sources, name);
  uniqueIds(article.platformGuides ?? [], name, 'platform');
  const guideRoutes = [article.versionOverview, ...(article.platformGuides ?? [])];
  if (guideRoutes.some((guide) => guide?.distributionIds.some((id) => !routes.has(id)))) {
    throw new Error(`${name}: guide refers to an unknown distribution ID`);
  }
  if (article.relatedCves?.includes(article.id)) {
    throw new Error(`${name}: relatedCves must not include the primary id`);
  }
  if (article.publishedAt && Date.parse(article.publishedAt) > Date.parse(article.updatedAt)) {
    throw new Error(`${name}: update date precedes publication`);
  }
  if (article.correction?.distributionIds.some((id) => !routes.has(id))) {
    throw new Error(`${name}: correction refers to an unknown distribution`);
  }
  const distributions = article.distributions.map((distribution) => {
    const { impact, fix, procedures } = distribution;
    if ((impact.status !== 'unknown' || fix.status !== 'unknown') && !distribution.checkedAt) {
      throw new Error(`${name}: confirmed distribution requires a check timestamp`);
    }
    if (impact.status !== 'affected' && fix.status === 'available') {
      throw new Error(`${name}: a required fix needs a confirmed affected distribution`);
    }
    const steps = Object.fromEntries(Object.entries(procedures).map(([key, procedure]) => {
      if (!procedure.template) return [key, procedure];
      const { id, revision } = procedure.template;
      const guide = read(`templates/${id}.json`);
      if (id.startsWith('demo-') !== demo || guide.product !== article.product
          || guide.distribution !== distribution.provider || guide.revision !== revision
          || typeof guide[key] !== 'string' || !guide[key].trim()) {
        throw new Error(`${name}: procedure template does not match ${distribution.id}`);
      }
      return [key, { ...procedure, text: guide[key] }];
    }));
    return { ...distribution, procedures: steps };
  });
  const visible = distributions.filter(({ id }) => !article.correction?.distributionIds.includes(id));
  const assessment = article.cvssAssessments[0];
  const cvss = assessment?.score ?? null;
  const confirmedExploit = article.exploitation?.status === 'confirmed';
  const hasJpAlert = article.sources.some((s) => s.id === 'jpcert-at' || s.id === 'ipa-alert');
  return {
    ...article, rawArticle: article, demo, distributions, visible, summary: article.correction?.reason ?? article.summary.text,
    noindex: demo || article.publishedAt === null,
    listed: demo || confirmedExploit || hasJpAlert || (cvss !== null && cvss >= 7.0),
    fixed: visible.map(({ fix }) => fix.version).filter(Boolean).join(' / ') || null,
    cvss, cvssVersion: assessment?.version ?? null,
  };
}

export function validateAdvisory(advisory, name) {
  const validate = advisory?.schemaVersion === 2 ? validateV2 : validateLegacy;
  if (!validate(advisory)) {
    throw new Error(`${name}: ${JSON.stringify(validate.errors)}`);
  }
  if (name !== `${advisory.id.toLowerCase()}.json`) {
    throw new Error(`${name}: filename must match ${advisory.id}`);
  }
  for (const source of advisory.sources) {
    const url = new URL(source.url);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error(`${name}: invalid source URL`);
    }
  }

  const demo = advisory.id.startsWith('DEMO-');
  if (advisory.schemaVersion === 2) return validateDistributionArticle(advisory, name, demo);
  if (advisory.versionRanges) checkVersionRanges(advisory.versionRanges, name);
  if (advisory.cvssVersion && advisory.cvss === null) {
    throw new Error(`${name}: CVSS version requires a score`);
  }
  const date = new Date(`${advisory.updatedAt}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== advisory.updatedAt) {
    throw new Error(`${name}: invalid update date`);
  }
  if (advisory.template.startsWith('demo-') !== demo) {
    throw new Error(`${name}: demo templates are reserved for demo records`);
  }
  const guide = read(`templates/${advisory.template}.json`);
  if (guide.product !== advisory.product || guide.distribution !== advisory.distribution
      || !['check', 'update', 'verify'].every((key) => typeof guide[key] === 'string' && guide[key].trim())) {
    throw new Error(`${name}: template does not match the product and distribution or is incomplete`);
  }
  const fixed = advisory.versionRanges
    ? advisory.versionRanges.map((row) => row.fixed).filter(Boolean).join(' / ') || null
    : advisory.fixed;
  return { ...advisory, fixed, demo, guide, noindex: demo, listed: demo || (advisory.cvss !== null && advisory.cvss >= 7.0) };
}

export function loadCatalog() {
  const ids = new Set();
  const catalogDir = process.env.CATALOG_DIR ? resolve(process.env.CATALOG_DIR) : resolve(root, 'catalog');
  const files = readdirSync(catalogDir).filter((name) => name.endsWith('.json'));

  return files.map((name) => {
    const advisory = JSON.parse(readFileSync(resolve(catalogDir, name), 'utf8'));
    if (ids.has(advisory?.id)) throw new Error(`Duplicate advisory ID: ${advisory.id}`);
    const verified = validateAdvisory(advisory, name);
    if (process.env.PAGES_PUBLISH === '1' && (verified.noindex || verified.schemaVersion !== 2)) {
      throw new Error(`${name}: Pages publication requires a published version 2 article`);
    }
    ids.add(advisory.id);
    return verified;
  }).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id));
}
