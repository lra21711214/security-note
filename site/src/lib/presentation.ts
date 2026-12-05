export const siteName = 'セキュリティ対応ノート';

type ArticleFacts = {
  id?: string;
  product?: string;
  title?: string;
  state?: string;
  fixed?: string | null;
  cvss?: number | null;
  cvssVersion?: string | null;
  exploitation?: { status: string };
  visible?: {
    provider?: string;
    impact: { status: string; conditions?: string };
    fix: { status: string; version?: string | null };
  }[];
};

export const exploitLabels = {
  confirmed: '確認あり',
  not_reported: '報告未確認',
  unknown: '未確認',
};

export const exploitFullLabels = {
  confirmed: '悪用確認あり',
  not_reported: '参照した情報源では悪用報告を確認できず',
  unknown: '確認未完了',
};

export const fixLabels = {
  available: '修正版公開済み',
  partial: '一部修正版あり',
  unavailable: '未修正',
  unknown: '修正版未確認',
  withdrawn: '撤回',
};

export function fixStatus(item: ArticleFacts): keyof typeof fixLabels {
  if (item.state === 'withdrawn') return 'withdrawn';
  if (!item.visible) return item.fixed ? 'available' : 'unknown';
  const applicable = item.visible.filter(({ impact }) => impact.status !== 'not_affected');
  const available = applicable.filter(({ fix }) => fix.status === 'available').length;
  if (available > 0) return available === applicable.length ? 'available' : 'partial';
  return applicable.length && applicable.every(({ fix }) => fix.status === 'not_available')
    ? 'unavailable' : 'unknown';
}

export function exploitStatus(item: ArticleFacts): keyof typeof exploitLabels {
  const value = item.exploitation?.status;
  return value === 'confirmed' || value === 'not_reported' ? value : 'unknown';
}

/** Compact fixed-version summary for index rows & article header summary (avoids 200-char version walls) */
export function fixedSummary(item: ArticleFacts): string | null {
  if (!item.visible || item.visible.length === 0) {
    if (!item.fixed) return null;
    const parts = item.fixed.split(' / ').filter(Boolean);
    return parts.length <= 2 ? item.fixed : `${parts[0]} 他（${parts.length}系統）`;
  }
  const fixedRoutes = item.visible.filter((r) => r.fix.status === 'available' && r.fix.version);
  if (fixedRoutes.length === 0) return null;
  if (fixedRoutes.length <= 2) {
    return fixedRoutes.map((r) => r.fix.version).join(' / ');
  }
  const providers = [...new Set(fixedRoutes.map((r) => r.provider).filter(Boolean))];
  const firstVer = fixedRoutes[0].fix.version;
  return providers.length > 1
    ? `${firstVer} 他（${providers.length}配布元・${fixedRoutes.length}経路）`
    : `${firstVer} 他（${fixedRoutes.length}系統）`;
}

export function displayDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value));
  return parts.filter(({ type }) => type !== 'literal').map(({ value }) => value).join('-');
}

export function displayTime(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parts = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const hour = parts.find(({ type }) => type === 'hour')?.value;
  const minute = parts.find(({ type }) => type === 'minute')?.value;
  return hour && minute ? `${hour}:${minute}` : null;
}

export function displayDateTime(value: string) {
  const date = displayDate(value);
  const time = displayTime(value);
  return time ? `${date} ${time} JST` : date;
}

export function shortDate(value: string) {
  return displayDate(value).slice(5);
}

export function cvssSeverityClass(score: number | null | undefined) {
  if (score == null) return 'muted';
  if (score >= 9.0) return 'sev-critical';
  if (score >= 7.0) return 'sev-high';
  return 'sev-medium';
}

export function gaMeasurementId() {
  const id = process.env.SITE_GA_ID?.trim();
  if (!id || !/^G-[A-Z0-9]{6,20}$/.test(id)) return null;
  return id;
}

export function googleSiteVerification() {
  const token = process.env.SITE_GOOGLE_VERIFICATION?.trim();
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return null;
  return token;
}

export function isSiteBeta() {
  const raw = process.env.SITE_BETA?.trim().toLowerCase();
  if (raw === '0' || raw === 'false' || raw === 'off') return false;
  return true;
}

export function issueBaseUrl() {
  const explicit = process.env.SITE_ISSUE_BASE?.trim();
  if (explicit && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues(?:\/new)?$/.test(explicit)) {
    return explicit.endsWith('/new') ? explicit : `${explicit}/new`;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) return null;
  return `https://github.com/${repository}/issues/new`;
}

export function issueUrl(cve?: string, article?: string) {
  const base = issueBaseUrl();
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set('template', 'error-report.yml');
  if (cve) {
    url.searchParams.set('title', `[誤り報告] ${cve} `);
    url.searchParams.set('cve', cve);
  }
  if (article) {
    url.searchParams.set('article_url', article);
  }
  return url.href;
}

export function shareSummaryText(item: ArticleFacts, exploit: keyof typeof exploitFullLabels, fix: keyof typeof fixLabels) {
  const cvss = item.cvss != null ? `CVSS ${item.cvssVersion ?? ''}: ${item.cvss.toFixed(1)}` : 'CVSS: 未評価';
  const fixed = fixedSummary(item) ?? fixLabels[fix];
  const lines = [
    `[脆弱性共有] ${item.id}（${item.product}）`,
    `■ 概要: ${item.title}（${cvss} / 悪用: ${exploitFullLabels[exploit]}）`,
    `■ 修正版: ${fixed}`,
    `■ 詳細・確認手順: __URL__`,
  ];
  return lines.join('\n');
}
