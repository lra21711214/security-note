const catalog = document.querySelector('[data-catalog]');
const form = document.querySelector<HTMLFormElement>('[data-catalog-search]');
const input = form?.querySelector<HTMLInputElement>('input[type="search"]');
const list = catalog?.querySelector('[data-feed]');
const select = catalog?.querySelector<HTMLSelectElement>('[data-sort]');
const reset = catalog?.querySelector<HTMLButtonElement>('[data-reset]');
const count = catalog?.querySelector('[data-result-count]');
const empty = catalog?.querySelector<HTMLElement>('[data-empty]');
const jumpHint = catalog?.querySelector<HTMLElement>('[data-jump-hint]');
const pagination = catalog?.querySelector<HTMLElement>('[data-pagination]');

if (catalog && form && input && list && select && reset && count && empty) {
  const PAGE_SIZE = 20;
  const VIEW_KEY = 'security-note:view-mode';
  const rows = [...list.querySelectorAll<HTMLElement>('[data-item]')];
  const facets = [...catalog.querySelectorAll<HTMLButtonElement>('[data-facet]')];
  const quickBtns = [...catalog.querySelectorAll<HTMLButtonElement>('[data-quick]')];
  const viewBtns = [...catalog.querySelectorAll<HTMLButtonElement>('[data-view-btn]')];
  const keys = ['category', 'product', 'exploit', 'fix'] as const;
  const selected = { category: '', product: '', exploit: '', fix: '' };
  let criticalOnly = false;
  let unfixedOnly = false;
  let viewMode: 'list' | 'card' = 'list';
  let visible: HTMLElement[] = rows;
  let currentPage = 1;
  const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase();
  const compact = (value: string) => value.replace(/[\s-]/g, '');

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

  function parseTs(value?: string): number | null {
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
    const query = normalize(input.value);
    const sorted = [...rows].sort((a, b) => {
      const updatedOrder = cmpDesc(parseTs(a.dataset.updated), parseTs(b.dataset.updated));
      const addedOrder = cmpDesc(
        parseTs(a.dataset.added ?? a.dataset.updated),
        parseTs(b.dataset.added ?? b.dataset.updated),
      );
      const cveOrder = cmpDesc(parseTs(a.dataset.cvePublished), parseTs(b.dataset.cvePublished));
      const scoreOrder = Number(b.dataset.cvss ?? -1) - Number(a.dataset.cvss ?? -1);
      if (select.value === 'cvss') return scoreOrder || addedOrder || updatedOrder;
      if (select.value === 'updated') return updatedOrder || addedOrder || scoreOrder;
      if (select.value === 'cve') return cveOrder || addedOrder || updatedOrder;
      return addedOrder || updatedOrder || scoreOrder;
    });
    list.querySelectorAll('.feed-day-header').forEach((node) => node.remove());
    list.append(...sorted);

    visible = sorted.filter((row) => {
      const text = normalize(row.dataset.search ?? '');
      const cves = `${row.dataset.cve ?? ''} ${row.dataset.relatedCves ?? ''}`.trim().split(/\s+/).map((v) => compact(normalize(v)));
      const compactQuery = compact(query);
      const matchesQuery = !query || query.split(/\s+/).every((word) => text.includes(word))
        || (/^(?:cve)?[\d\s-]+$/.test(query) && cves.some((c) => c.includes(compactQuery)));
      const matchesFacets = keys.every((key) => !selected[key] || row.dataset[key] === selected[key]);
      const matchesCrit = !criticalOnly || Number(row.dataset.cvss ?? -1) >= 9.0;
      const matchesUnfixed = !unfixedOnly || row.dataset.fix !== 'available';
      return matchesQuery && matchesFacets && matchesCrit && matchesUnfixed;
    });

    const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(visible.length, startIdx + PAGE_SIZE);
    const pageRows = visible.slice(startIdx, endIdx);
    const pageSet = new Set(pageRows);

    for (const row of sorted) {
      row.hidden = !pageSet.has(row);
    }

    if ((select.value === 'added' || select.value === 'updated') && pageRows.length > 0) {
      const dayAttr = select.value === 'updated' ? 'updatedDay' : 'addedDay';
      const now = new Date();
      const today = jstYmd(now);
      const yesterday = jstYmd(new Date(now.getTime() - 86_400_000));
      const dayCounts = new Map<string, number>();
      for (const row of pageRows) {
        const day = row.dataset[dayAttr] ?? '';
        if (day) dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
      }
      let prevDay = '';
      for (const row of pageRows) {
        const day = row.dataset[dayAttr] ?? '';
        if (day && day !== prevDay) {
          prevDay = day;
          const li = document.createElement('li');
          li.className = 'feed-day-header tabular';
          li.setAttribute('aria-hidden', 'true');
          const label = day === today ? `今日（${day}）` : (day === yesterday ? `昨日（${day}）` : day);
          const spanLabel = document.createElement('span');
          spanLabel.textContent = label;
          const spanCount = document.createElement('span');
          spanCount.textContent = `${dayCounts.get(day) ?? 0}件`;
          li.append(spanLabel, spanCount);
          list.insertBefore(li, row);
        }
      }
    }

    for (const facet of facets) {
      const key = facet.dataset.facet as keyof typeof selected;
      facet.setAttribute('aria-pressed', String(selected[key] === facet.dataset.value));
    }
    const isAllQuick = !selected.exploit && !criticalOnly && !unfixedOnly;
    for (const btn of quickBtns) {
      const mode = btn.dataset.quick;
      const pressed = mode === 'all' ? isAllQuick
        : mode === 'kev' ? selected.exploit === 'confirmed'
        : mode === 'critical' ? criticalOnly
        : mode === 'unfixed' ? unfixedOnly
        : false;
      btn.setAttribute('aria-pressed', String(pressed));
    }
    count.textContent = visible.length === rows.length ? `${visible.length}件` : `${visible.length} / ${rows.length}件`;
    empty.hidden = visible.length > 0 || rows.length === 0;
    reset.hidden = !query && keys.every((key) => !selected[key]) && !criticalOnly && !unfixedOnly && select.value === 'added';
    if (jumpHint) jumpHint.hidden = !(visible.length === 1 && query);
    renderPagination(visible.length, startIdx, endIdx, totalPages);

    if (save) {
      const url = new URL(location.href);
      const sortParam = select.value === 'added' ? '' : select.value;
      const pageParam = currentPage > 1 ? String(currentPage) : '';
      const critParam = criticalOnly ? '1' : '';
      const unfixedParam = unfixedOnly ? '1' : '';
      for (const [key, value] of Object.entries({ q: input.value.trim(), ...selected, crit: critParam, unfixed: unfixedParam, sort: sortParam, page: pageParam })) {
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
    for (const key of keys) selected[key] = '';
    render(true);
    input.focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    currentPage = 1;
    render(true);
    if (visible.length === 1 && input.value.trim()) {
      const match = visible[0].querySelector<HTMLAnchorElement>('.feed-title');
      if (match) location.assign(match.href);
    }
  });
  const panel = catalog.querySelector<HTMLDetailsElement>('.facet-details');
  if (panel && matchMedia('(max-width: 960px)').matches && !location.hash) panel.open = false;
  for (const element of catalog.querySelectorAll<HTMLElement>('[data-enhancement]')) element.hidden = false;
  render(false);
}
