import { searchAliasesFor } from '../lib/taxonomy';
import { loadWatchedProducts } from '../lib/watchlist';
import type { AdvisoryIndexItem } from '../pages/advisories-index.json';

const catalog = document.querySelector<HTMLElement>('[data-catalog]');
const form = document.querySelector<HTMLFormElement>('[data-catalog-search]');
const input = form?.querySelector<HTMLInputElement>('input[type="search"]');
const list = catalog?.querySelector<HTMLElement>('[data-feed]');
const select = catalog?.querySelector<HTMLSelectElement>('[data-sort]');
const reset = catalog?.querySelector<HTMLButtonElement>('[data-reset]');
const count = catalog?.querySelector<HTMLElement>('[data-result-count]');
const empty = catalog?.querySelector<HTMLElement>('[data-empty]');
const jumpHint = catalog?.querySelector<HTMLElement>('[data-jump-hint]');
const watchHint = catalog?.querySelector<HTMLElement>('[data-watch-hint]');
const pagination = catalog?.querySelector<HTMLElement>('[data-pagination]');

if (catalog && form && input && list && select && reset && count && empty) {
  const PAGE_SIZE = 40;
  const VIEW_KEY = 'security-note:view-mode';
  const indexUrl = catalog.dataset.indexUrl ?? '';
  const productsUrl = catalog.dataset.productsUrl ?? '/products/';
  const totalCountFallback = Number.parseInt(catalog.dataset.totalCount ?? '0', 10) || 0;

  const facets = [...catalog.querySelectorAll<HTMLButtonElement>('[data-facet]')];
  const quickBtns = [...catalog.querySelectorAll<HTMLButtonElement>('[data-quick]')];
  const viewBtns = [...catalog.querySelectorAll<HTMLButtonElement>('[data-view-btn]')];
  const keys = ['category', 'product', 'exploit', 'fix'] as const;
  const selected = { category: '', product: '', exploit: '', fix: '' };

  let criticalOnly = false;
  let unfixedOnly = false;
  let watchedOnly = false;
  let viewMode: 'list' | 'card' = 'list';
  let currentPage = 1;
  let items: AdvisoryIndexItem[] = [];
  let visibleItems: AdvisoryIndexItem[] = [];
  let indexLoaded = false;

  const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase();
  const compact = (value: string) => value.replace(/[\s-]/g, '');

  function hydrateSearchText(item: AdvisoryIndexItem): AdvisoryIndexItem {
    const combined = [
      item.id,
      ...(Array.isArray(item.relatedCves) ? item.relatedCves : []),
      item.product,
      item.title,
      item.search,
      searchAliasesFor(item.product, item.title),
    ]
      .filter(Boolean)
      .join(' ');
    return { ...item, search: normalize(combined) };
  }

  function parseSsrFallback(): AdvisoryIndexItem[] {
    const domRows = [...list!.querySelectorAll<HTMLElement>('[data-item]')];
    return domRows.map((el) => {
      const link = el.querySelector<HTMLAnchorElement>('.feed-title');
      const cvssVal = Number(el.dataset.cvss ?? -1);
      const pill = el.querySelector<HTMLElement>('.cvss-pill');
      const pillClasses = pill ? [...pill.classList].filter((c) => c !== 'cvss-pill').join(' ') : 'muted';
      const updatedVal = el.querySelector<HTMLElement>('.meta-updated-val')?.textContent?.trim() ?? '';
      const updatedParts = updatedVal.split(/\s+/);
      const cveTime = el.querySelector<HTMLElement>('.feed-dates time.mono')?.textContent?.trim() ?? null;
      const relatedRaw = (el.dataset.relatedCves ?? '').trim();
      const fixVal = el.dataset.fix ?? 'unknown';
      const warnLabel = el.querySelector<HTMLElement>('.label-warn')?.textContent?.trim() ?? '';
      const versionsText = el.querySelector<HTMLElement>('.feed-versions')?.textContent?.replace(/^修正\s+/, '').trim() ?? null;
      return {
        id: el.dataset.cve ?? '',
        title: link?.textContent?.trim() ?? '',
        product: el.dataset.product ?? '',
        url: link?.getAttribute('href') ?? '#',
        state: link?.classList.contains('is-retracted-title') ? 'withdrawn' : 'published',
        cvss: Number.isFinite(cvssVal) && cvssVal >= 0 ? cvssVal : null,
        cvssVersion: null,
        cvssClass: pillClasses || 'muted',
        exploit: el.dataset.exploit ?? 'unconfirmed',
        fix: fixVal,
        fixLabel: warnLabel || (fixVal === 'available' ? '修正版あり' : fixVal === 'withdrawn' ? '撤回' : '未確認'),
        fixedText: versionsText,
        relatedCves: relatedRaw ? relatedRaw.split(/\s+/) : [],
        category: el.dataset.category ?? 'client_other',
        addedAt: el.dataset.added ?? el.dataset.updated ?? '',
        updatedAt: el.dataset.updated ?? '',
        addedDay: el.dataset.addedDay ?? '',
        updatedDay: el.dataset.updatedDay ?? '',
        updatedTime: updatedParts[1] ?? null,
        cvePublishedAt: el.dataset.cvePublished || null,
        cvePublishedDay: cveTime,
        demo: el.textContent?.includes('架空データ') ?? false,
        search: normalize(el.dataset.search ?? ''),
      };
    });
  }

  items = parseSsrFallback();

  function jstYmd(dateObj: Date): string {
    const parts = new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(dateObj);
    return parts.filter(({ type }) => type !== 'literal').map(({ value }) => value).join('-');
  }

  function applyViewMode(next: 'list' | 'card', persist: boolean) {
    viewMode = next;
    if (list) list.dataset.view = viewMode;
    for (const btn of viewBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.viewBtn === viewMode));
    }
    if (persist) {
      try { localStorage.setItem(VIEW_KEY, viewMode); } catch {}
    }
  }

  function createFeedItemEl(item: AdvisoryIndexItem): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'feed-item';
    li.dataset.item = '';
    li.dataset.cve = item.id;

    const main = document.createElement('div');
    main.className = 'feed-main';

    const titleRow = document.createElement('div');
    titleRow.className = 'feed-title-row';
    const a = document.createElement('a');
    a.className = item.state === 'withdrawn' ? 'feed-title is-retracted-title' : 'feed-title';
    a.href = item.url;
    a.textContent = item.title;
    titleRow.append(a);

    const meta = document.createElement('div');
    meta.className = 'feed-meta tabular';
    const cveCode = document.createElement('code');
    cveCode.className = item.state === 'withdrawn' ? 'feed-cve retracted' : 'feed-cve';
    cveCode.textContent = item.id;
    meta.append(cveCode);

    if (item.relatedCves.length > 0) {
      const rel = document.createElement('span');
      rel.className = 'feed-related-cves';
      rel.title = `同一告知・同内容の関連CVE: ${item.relatedCves.join(', ')}`;
      rel.textContent = `+${item.relatedCves.length} CVE`;
      meta.append(rel);
    }

    const prodChip = document.createElement('span');
    prodChip.className = 'feed-product-chip';
    prodChip.textContent = item.product;
    meta.append(prodChip);

    if (item.fixedText) {
      const vers = document.createElement('span');
      vers.className = 'feed-versions';
      vers.textContent = `修正 ${item.fixedText}`;
      meta.append(vers);
    }

    if (item.demo) {
      const demoSpan = document.createElement('span');
      demoSpan.textContent = '架空データ';
      meta.append(demoSpan);
    }

    const dates = document.createElement('div');
    dates.className = 'feed-dates tabular';
    if (item.cvePublishedAt && item.cvePublishedDay) {
      const cveItem = document.createElement('span');
      cveItem.className = 'meta-date-item';
      cveItem.append('CVE公開 ');
      const cveTime = document.createElement('time');
      cveTime.className = 'mono';
      cveTime.dateTime = item.cvePublishedAt;
      cveTime.textContent = item.cvePublishedDay;
      cveItem.append(cveTime);
      const sep = document.createElement('span');
      sep.className = 'meta-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '·';
      dates.append(cveItem, sep);
    }

    const updItem = document.createElement('span');
    updItem.className = 'meta-date-item';
    updItem.append('記事更新 ');
    const updTime = document.createElement('time');
    updTime.dateTime = item.updatedAt;
    const valSpan = document.createElement('span');
    valSpan.className = 'meta-updated-val';
    valSpan.textContent = item.updatedTime ? `${item.updatedDay} ${item.updatedTime}` : item.updatedDay;
    updTime.append(valSpan);
    if (item.updatedTime) {
      const tzSpan = document.createElement('span');
      tzSpan.className = 'meta-tz';
      tzSpan.textContent = ' JST';
      updTime.append(tzSpan);
    }
    updItem.append(updTime);
    dates.append(updItem);

    main.append(titleRow, meta, dates);

    const right = document.createElement('div');
    right.className = 'feed-right';
    const cvssPill = document.createElement('span');
    cvssPill.className = `cvss-pill ${item.cvssClass}`;
    cvssPill.title = item.cvss == null ? 'CVSS未評価' : `CVSS ${item.cvssVersion ?? ''}`;
    cvssPill.textContent = item.cvss != null ? item.cvss.toFixed(1) : '—';
    right.append(cvssPill);

    if (item.exploit === 'confirmed') {
      const kev = document.createElement('span');
      kev.className = 'label label-kev';
      kev.textContent = 'KEV';
      right.append(kev);
    }
    if (item.fix === 'withdrawn') {
      const wd = document.createElement('span');
      wd.className = 'label';
      wd.textContent = '撤回';
      right.append(wd);
    }
    if (item.fix === 'unavailable' || item.fix === 'partial') {
      const warn = document.createElement('span');
      warn.className = 'label label-warn';
      warn.textContent = item.fixLabel;
      right.append(warn);
    }

    li.append(main, right);
    return li;
  }

  function buildPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages: (number | 'ellipsis')[] = [1];
    if (current > 3) pages.push('ellipsis');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (current < total - 2) pages.push('ellipsis');
    pages.push(total);
    return pages;
  }

  function renderPagination(totalItems: number, startIdx: number, endIdx: number, totalPages: number) {
    if (!pagination) return;
    if (totalPages <= 1) {
      pagination.hidden = true;
      pagination.replaceChildren();
      return;
    }
    pagination.hidden = false;
    const info = document.createElement('span');
    info.className = 'pagination-info';
    info.textContent = `${startIdx + 1}〜${endIdx}件を表示 / 全${totalItems}件`;

    const controls = document.createElement('div');
    controls.className = 'pagination-controls';

    const makeBtn = (label: string, targetPage: number, disabled: boolean, isCurrent = false) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'page-btn';
      btn.textContent = label;
      btn.disabled = disabled;
      if (isCurrent) btn.setAttribute('aria-current', 'page');
      btn.addEventListener('click', () => {
        if (targetPage === currentPage || targetPage < 1 || targetPage > totalPages) return;
        currentPage = targetPage;
        render(true);
        catalog?.querySelector('.feed-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return btn;
    };

    controls.append(makeBtn('前へ', currentPage - 1, currentPage <= 1));
    for (const item of buildPageNumbers(currentPage, totalPages)) {
      if (item === 'ellipsis') {
        const span = document.createElement('span');
        span.className = 'page-ellipsis';
        span.textContent = '…';
        span.setAttribute('aria-hidden', 'true');
        controls.append(span);
      } else {
        controls.append(makeBtn(String(item), item, false, item === currentPage));
      }
    }
    controls.append(makeBtn('次へ', currentPage + 1, currentPage >= totalPages));

    pagination.replaceChildren(info, controls);
  }

  function renderWatchHint(watchedList: string[]) {
    if (!watchHint) return;
    if (!watchedOnly) {
      watchHint.hidden = true;
      watchHint.replaceChildren();
      return;
    }
    watchHint.hidden = false;
    if (watchedList.length === 0) {
      const msg = document.createElement('span');
      msg.textContent = 'マイウォッチ製品がまだ登録されていません。';
      const link = document.createElement('a');
      link.className = 'watch-hint-link';
      link.href = productsUrl;
      link.textContent = '製品一覧で ☆ ウォッチ登録する →';
      watchHint.replaceChildren(msg, link);
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'watch-hint-chips';
    const label = document.createElement('span');
    label.className = 'watch-hint-label';
    label.textContent = 'ウォッチ中:';
    wrap.append(label);
    for (const prod of watchedList.slice(0, 8)) {
      const pill = document.createElement('span');
      pill.className = 'watch-hint-pill';
      pill.textContent = prod;
      wrap.append(pill);
    }
    if (watchedList.length > 8) {
      const more = document.createElement('span');
      more.className = 'watch-hint-pill';
      more.textContent = `+${watchedList.length - 8}`;
      wrap.append(more);
    }
    const editLink = document.createElement('a');
    editLink.className = 'watch-hint-link';
    editLink.href = productsUrl;
    editLink.textContent = '編集 →';
    watchHint.replaceChildren(wrap, editLink);
  }

  function parseTs(value?: string | null): number | null {
    const t = Date.parse(value ?? '');
    return Number.isFinite(t) ? t : null;
  }

  function cmpDesc(a: number | null, b: number | null): number {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return b - a;
  }

  function render(save: boolean) {
    if (!input || !select || !reset || !count || !empty || !list) return;
    const watchedList = loadWatchedProducts();
    const watchedSet = new Set(watchedList);
    const query = normalize(input.value);
    const compactQuery = compact(query);
    const words = query ? query.split(/\s+/) : [];
    const cveLikeQuery = /^(?:cve)?[\d\s-]+$/.test(query);

    const sorted = [...items].sort((a, b) => {
      const updatedOrder = cmpDesc(parseTs(a.updatedAt), parseTs(b.updatedAt));
      const addedOrder = cmpDesc(parseTs(a.addedAt || a.updatedAt), parseTs(b.addedAt || b.updatedAt));
      const cveOrder = cmpDesc(parseTs(a.cvePublishedAt), parseTs(b.cvePublishedAt));
      const scoreOrder = (b.cvss ?? -1) - (a.cvss ?? -1);
      if (select.value === 'cvss') return scoreOrder || addedOrder || updatedOrder;
      if (select.value === 'updated') return updatedOrder || addedOrder || scoreOrder;
      if (select.value === 'cve') return cveOrder || addedOrder || updatedOrder;
      return addedOrder || updatedOrder || scoreOrder;
    });

    visibleItems = sorted.filter((item) => {
      const matchesQuery =
        !query ||
        words.every((word) => item.search.includes(word)) ||
        (cveLikeQuery &&
          [item.id, ...item.relatedCves].some((c) => compact(normalize(c)).includes(compactQuery)));
      const matchesFacets =
        (!selected.category || item.category === selected.category) &&
        (!selected.product || item.product === selected.product) &&
        (!selected.exploit || item.exploit === selected.exploit) &&
        (!selected.fix || item.fix === selected.fix);
      const matchesCrit = !criticalOnly || (item.cvss ?? -1) >= 9.0;
      const matchesUnfixed = !unfixedOnly || item.fix !== 'available';
      const matchesWatched = !watchedOnly || watchedSet.has(item.product);
      return matchesQuery && matchesFacets && matchesCrit && matchesUnfixed && matchesWatched;
    });

    const totalAll = indexLoaded ? items.length : Math.max(items.length, totalCountFallback);
    const totalVisible = visibleItems.length;
    const totalPages = Math.max(1, Math.ceil(totalVisible / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(totalVisible, startIdx + PAGE_SIZE);
    const pageItems = visibleItems.slice(startIdx, endIdx);

    const frag = document.createDocumentFragment();
    const showDayHeaders = (select.value === 'added' || select.value === 'updated') && pageItems.length > 0;
    const now = new Date();
    const today = showDayHeaders ? jstYmd(now) : '';
    const yesterday = showDayHeaders ? jstYmd(new Date(now.getTime() - 86_400_000)) : '';
    const dayAttr = select.value === 'updated' ? 'updatedDay' : 'addedDay';
    const dayTotalCounts = new Map<string, number>();
    const dayPageCounts = new Map<string, number>();
    if (showDayHeaders) {
      for (const item of visibleItems) {
        const day = item[dayAttr];
        if (day) dayTotalCounts.set(day, (dayTotalCounts.get(day) ?? 0) + 1);
      }
      for (const item of pageItems) {
        const day = item[dayAttr];
        if (day) dayPageCounts.set(day, (dayPageCounts.get(day) ?? 0) + 1);
      }
    }

    let prevDay = '';
    for (const item of pageItems) {
      if (showDayHeaders) {
        const day = item[dayAttr];
        if (day && day !== prevDay) {
          prevDay = day;
          const headerLi = document.createElement('li');
          headerLi.className = 'feed-day-header tabular';
          headerLi.setAttribute('aria-hidden', 'true');
          const label = day === today ? `今日（${day}）` : day === yesterday ? `昨日（${day}）` : day;
          const spanLabel = document.createElement('span');
          spanLabel.textContent = label;
          const spanCount = document.createElement('span');
          const totalForDay = dayTotalCounts.get(day) ?? 0;
          const pageForDay = dayPageCounts.get(day) ?? 0;
          spanCount.textContent = totalForDay > pageForDay
            ? `全${totalForDay}件（このページ ${pageForDay}件）`
            : `${totalForDay}件`;
          headerLi.append(spanLabel, spanCount);
          frag.append(headerLi);
        }
      }
      frag.append(createFeedItemEl(item));
    }
    list.replaceChildren(frag);

    for (const facet of facets) {
      const key = facet.dataset.facet as keyof typeof selected;
      facet.setAttribute('aria-pressed', String(selected[key] === facet.dataset.value));
    }
    const isAllQuick = !selected.exploit && !criticalOnly && !unfixedOnly && !watchedOnly;
    for (const btn of quickBtns) {
      const mode = btn.dataset.quick;
      if (mode === 'watched') {
        btn.textContent = watchedList.length > 0 ? `★ マイウォッチ (${watchedList.length})` : '★ マイウォッチ';
      }
      const pressed =
        mode === 'all' ? isAllQuick
        : mode === 'watched' ? watchedOnly
        : mode === 'kev' ? selected.exploit === 'confirmed'
        : mode === 'critical' ? criticalOnly
        : mode === 'unfixed' ? unfixedOnly
        : false;
      btn.setAttribute('aria-pressed', String(pressed));
    }

    renderWatchHint(watchedList);
    count.textContent = totalVisible === totalAll ? `${totalVisible}件` : `${totalVisible} / ${totalAll}件`;
    empty.hidden = totalVisible > 0 || totalAll === 0 || (watchedOnly && watchedList.length === 0);
    reset.hidden =
      !query &&
      keys.every((key) => !selected[key]) &&
      !criticalOnly &&
      !unfixedOnly &&
      !watchedOnly &&
      select.value === 'added';
    if (jumpHint) jumpHint.hidden = !(totalVisible === 1 && query);
    renderPagination(totalVisible, startIdx, endIdx, totalPages);

    if (save) {
      const url = new URL(location.href);
      const sortParam = select.value === 'added' ? '' : select.value;
      const pageParam = currentPage > 1 ? String(currentPage) : '';
      const critParam = criticalOnly ? '1' : '';
      const unfixedParam = unfixedOnly ? '1' : '';
      const watchedParam = watchedOnly ? '1' : '';
      for (const [key, value] of Object.entries({
        q: input.value.trim(),
        ...selected,
        crit: critParam,
        unfixed: unfixedParam,
        watched: watchedParam,
        sort: sortParam,
        page: pageParam,
      })) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null, '', url);
    }
  }

  const params = new URLSearchParams(location.search);
  input.value = params.get('q') ?? '';
  const initialSort = params.get('sort');
  select.value = initialSort === 'cvss' || initialSort === 'updated' || initialSort === 'cve' ? initialSort : 'added';
  const initialPage = Number.parseInt(params.get('page') ?? '1', 10);
  if (Number.isFinite(initialPage) && initialPage >= 1) currentPage = initialPage;
  criticalOnly = params.get('crit') === '1';
  unfixedOnly = params.get('unfixed') === '1';
  watchedOnly = params.get('watched') === '1';
  try {
    const savedView = localStorage.getItem(VIEW_KEY);
    if (savedView === 'card' || savedView === 'list') applyViewMode(savedView, false);
  } catch {}
  for (const key of keys) {
    const value = params.get(key);
    if (value) {
      if (key === 'product' || facets.some((button) => button.dataset.facet === key && button.dataset.value === value)) {
        selected[key] = value;
      }
    }
  }
  for (const btn of viewBtns) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.viewBtn === 'card' ? 'card' : 'list';
      applyViewMode(next, true);
    });
  }
  for (const btn of quickBtns) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.quick;
      if (mode === 'all') {
        selected.exploit = '';
        selected.fix = '';
        criticalOnly = false;
        unfixedOnly = false;
        watchedOnly = false;
      } else if (mode === 'watched') {
        watchedOnly = !watchedOnly;
      } else if (mode === 'kev') {
        selected.exploit = selected.exploit === 'confirmed' ? '' : 'confirmed';
      } else if (mode === 'critical') {
        criticalOnly = !criticalOnly;
      } else if (mode === 'unfixed') {
        unfixedOnly = !unfixedOnly;
        if (unfixedOnly) selected.fix = '';
      }
      currentPage = 1;
      render(true);
    });
  }
  for (const button of facets) {
    button.disabled = false;
    button.addEventListener('click', () => {
      const key = button.dataset.facet as keyof typeof selected;
      selected[key] = button.dataset.value ?? '';
      if (key === 'fix' && selected.fix) unfixedOnly = false;
      currentPage = 1;
      render(true);
    });
  }
  input.addEventListener('input', () => {
    currentPage = 1;
    render(true);
  });
  select.addEventListener('change', () => {
    currentPage = 1;
    render(true);
  });
  reset.addEventListener('click', () => {
    input.value = '';
    select.value = 'added';
    currentPage = 1;
    criticalOnly = false;
    unfixedOnly = false;
    watchedOnly = false;
    for (const key of keys) selected[key] = '';
    render(true);
    input.focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    currentPage = 1;
    render(true);
    if (visibleItems.length === 1 && input.value.trim()) {
      location.assign(visibleItems[0].url);
    }
  });
  const panel = catalog.querySelector<HTMLDetailsElement>('.facet-details');
  if (panel && matchMedia('(max-width: 960px)').matches && !location.hash) panel.open = false;
  for (const element of catalog.querySelectorAll<HTMLElement>('[data-enhancement]')) element.hidden = false;
  render(false);

  if (indexUrl) {
    fetch(indexUrl, { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AdvisoryIndexItem[] | null) => {
        if (Array.isArray(data) && data.length > 0) {
          items = data.map(hydrateSearchText);
          indexLoaded = true;
          render(false);
        }
      })
      .catch(() => {
        // Keep SSR initial page fallback
      });
  }
}
