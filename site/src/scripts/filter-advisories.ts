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
  const rows = [...list.querySelectorAll<HTMLElement>('[data-item]')];
  const facets = [...catalog.querySelectorAll<HTMLButtonElement>('[data-facet]')];
  const keys = ['category', 'product', 'exploit', 'fix'] as const;
  const selected = { category: '', product: '', exploit: '', fix: '' };
  let visible: HTMLElement[] = rows;
  let currentPage = 1;
  const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase();
  const compact = (value: string) => value.replace(/[\s-]/g, '');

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
    list.append(...sorted);

    visible = sorted.filter((row) => {
      const text = normalize(row.dataset.search ?? '');
      const cve = compact(normalize(row.dataset.cve ?? ''));
      const matchesQuery = !query || query.split(/\s+/).every((word) => text.includes(word))
        || (/^(?:cve)?[\d\s-]+$/.test(query) && cve.includes(compact(query)));
      const matchesFacets = keys.every((key) => !selected[key] || row.dataset[key] === selected[key]);
      return matchesQuery && matchesFacets;
    });

    const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(visible.length, startIdx + PAGE_SIZE);
    const pageSet = new Set(visible.slice(startIdx, endIdx));

    for (const row of sorted) {
      row.hidden = !pageSet.has(row);
    }

    for (const facet of facets) {
      const key = facet.dataset.facet as keyof typeof selected;
      facet.setAttribute('aria-pressed', String(selected[key] === facet.dataset.value));
    }
    count.textContent = visible.length === rows.length ? `${visible.length}件` : `${visible.length} / ${rows.length}件`;
    empty.hidden = visible.length > 0 || rows.length === 0;
    reset.hidden = !query && keys.every((key) => !selected[key]) && select.value === 'added';
    if (jumpHint) jumpHint.hidden = !(visible.length === 1 && query);
    renderPagination(visible.length, startIdx, endIdx, totalPages);

    if (save) {
      const url = new URL(location.href);
      const sortParam = select.value === 'added' ? '' : select.value;
      const pageParam = currentPage > 1 ? String(currentPage) : '';
      for (const [key, value] of Object.entries({ q: input.value.trim(), ...selected, sort: sortParam, page: pageParam })) {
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
  for (const key of keys) {
    const value = params.get(key);
    if (value) {
      if (key === 'product' || facets.some((button) => button.dataset.facet === key && button.dataset.value === value)) {
        selected[key] = value;
      }
    }
  }
  for (const button of facets) {
    button.disabled = false;
    button.addEventListener('click', () => {
      const key = button.dataset.facet as keyof typeof selected;
      selected[key] = button.dataset.value ?? '';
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
