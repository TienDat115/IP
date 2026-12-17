/* CinePhim TV - Khám phá: lọc theo thể loại / quốc gia / năm / loại + phân trang */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;
    const PAGE_SIZE = 10;
    const MAX_SCAN_PAGES = 10;
    const DIM_ORDER = ['category', 'country', 'year', 'type'];
    const TYPE_OPTIONS = [
        { slug: 'phim-bo', name: 'Phim bộ' },
        { slug: 'phim-le', name: 'Phim lẻ' }
    ];

    const FILTER_DEFS = {
        category: { label: 'Thể loại', multi: true, options: window.CineTV.NGONC_CATEGORIES },
        country: { label: 'Quốc gia', multi: true, options: window.CineTV.NGUONC_COUNTRIES },
        year: { label: 'Năm', multi: false, options: window.CineTV.NGONC_YEARS },
        type: { label: 'Loại', multi: false, options: TYPE_OPTIONS }
    };

    const filters = { category: [], country: [], year: [], type: [] };
    let currentPage = 1;
    let requestSeq = 0;
    let loadingResults = false;
    let combo = null;
    let sheetDim = null;
    let sheetDraft = new Set();

    const filterBar = document.getElementById('filterBar');
    const grid = document.getElementById('movieGrid');
    const meta = document.getElementById('resultMeta');
    const noticeBox = document.getElementById('noticeBox');
    const pageInfo = document.getElementById('pageInfo');
    const prevBtn = document.getElementById('prevPage');
    const nextBtn = document.getElementById('nextPage');
    const overlay = document.getElementById('filterOverlay');
    const sheetTitle = document.getElementById('sheetTitle');
    const sheetChips = document.getElementById('sheetChips');
    const sheetClear = document.getElementById('sheetClear');

    const detailCache = new Map();

    /* ----------------------------- URL <-> state --------------------------- */

    function optionExists(dim, slug) {
        return FILTER_DEFS[dim].options.some((opt) => opt.slug === slug);
    }

    function readFromUrl() {
        const params = new URLSearchParams(window.location.search);
        DIM_ORDER.forEach((dim) => {
            const raw = params.get(dim) || '';
            const values = raw.split(',').map((v) => v.trim()).filter(Boolean);
            const valid = [];
            values.forEach((v) => {
                if (!optionExists(dim, v) || valid.includes(v)) return;
                if (FILTER_DEFS[dim].multi) valid.push(v);
                else if (!valid.length) valid.push(v);
            });
            filters[dim] = valid;
        });
        const p = parseInt(params.get('page') || '1', 10);
        currentPage = Number.isFinite(p) && p > 0 ? p : 1;
    }

    function writeToUrl() {
        const params = new URLSearchParams();
        DIM_ORDER.forEach((dim) => {
            if (filters[dim].length) params.set(dim, filters[dim].join(','));
        });
        if (currentPage > 1) params.set('page', String(currentPage));
        const qs = params.toString();
        const url = window.location.pathname + (qs ? '?' + qs : '');
        try { window.history.replaceState(null, '', url); } catch (err) { /* ignore */ }
    }

    function activeDims() {
        return DIM_ORDER.filter((dim) => filters[dim].length > 0);
    }

    function optionName(dim, slug) {
        const opt = FILTER_DEFS[dim].options.find((o) => o.slug === slug);
        return opt ? opt.name : slug;
    }

    /* ------------------------------ Filter bar ----------------------------- */

    function renderFilterBar() {
        const buttons = DIM_ORDER.map((dim) => {
            const def = FILTER_DEFS[dim];
            const values = filters[dim];
            const has = values.length > 0;
            let text = 'Tất cả';
            if (has) {
                const names = values.map((slug) => optionName(dim, slug));
                text = names.join(', ');
                if (text.length > 26) text = text.slice(0, 25) + '…';
            }
            return `
                <button type="button" class="filter-btn${has ? ' has-value' : ''}" data-filter-dim="${dim}" aria-label="${esc(def.label)}: ${esc(has ? text : 'Tất cả')}">
                    <span class="filter-label">${esc(def.label)}</span>
                    <span class="filter-value">${esc(text)}</span>
                    ${UI.icon('chevronDown', 'chev')}
                </button>`;
        }).join('');
        const hasAny = activeDims().length > 0;
        filterBar.innerHTML = `${buttons}
            <button type="button" class="btn btn-ghost btn-sm filter-clear" id="clearFilters"${hasAny ? '' : ' disabled'}>${UI.icon('refresh')}<span>Xóa bộ lọc</span></button>`;
    }

    filterBar.addEventListener('click', (event) => {
        const filterBtn = event.target.closest('[data-filter-dim]');
        if (filterBtn) {
            openSheet(filterBtn.getAttribute('data-filter-dim'), filterBtn);
            return;
        }
        if (event.target.closest('#clearFilters')) {
            DIM_ORDER.forEach((dim) => { filters[dim] = []; });
            currentPage = 1;
            combo = null;
            writeToUrl();
            renderFilterBar();
            const firstFilter = filterBar.querySelector('[data-filter-dim]');
            if (window.Nav && firstFilter) Nav.focus(firstFilter, { scroll: false });
            loadResults({ keepFocusOn: 'clear' });
        }
    });

    /* ------------------------------- Filter sheet -------------------------- */

    function updateSheetChips() {
        sheetChips.querySelectorAll('[data-chip-slug]').forEach((chip) => {
            const slug = chip.getAttribute('data-chip-slug');
            const active = slug === '' ? sheetDraft.size === 0 : sheetDraft.has(slug);
            chip.classList.toggle('is-active', active);
            chip.setAttribute('aria-pressed', String(active));
        });
    }

    function renderSheetChips() {
        const def = FILTER_DEFS[sheetDim];
        const allOption = `<button type="button" class="chip${sheetDraft.size === 0 ? ' is-active' : ''}" data-chip-slug="" aria-pressed="${sheetDraft.size === 0}">Tất cả</button>`;
        const options = def.options.map((opt) => {
            const active = sheetDraft.has(opt.slug);
            return `<button type="button" class="chip${active ? ' is-active' : ''}" data-chip-slug="${esc(opt.slug)}" aria-pressed="${active}">${esc(opt.name)}</button>`;
        }).join('');
        sheetChips.innerHTML = allOption + options;
    }

    function openSheet(dim, triggerEl) {
        sheetDim = dim;
        sheetDraft = new Set(filters[dim]);
        const def = FILTER_DEFS[dim];
        sheetTitle.textContent = `${def.label}${def.multi ? ' (có thể chọn nhiều)' : ''}`;
        renderSheetChips();
        UI.openOverlay(overlay, {
            returnFocus: triggerEl || undefined,
            initialFocus: () => {
                const active = sheetChips.querySelector('.chip.is-active');
                return active || sheetChips.querySelector('.chip');
            }
        });
    }

    sheetChips.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-chip-slug]');
        if (!chip || !sheetDim) return;
        const slug = chip.getAttribute('data-chip-slug');
        const def = FILTER_DEFS[sheetDim];
        if (slug === '') {
            sheetDraft.clear();
        } else if (def.multi) {
            if (sheetDraft.has(slug)) sheetDraft.delete(slug);
            else sheetDraft.add(slug);
        } else {
            sheetDraft.clear();
            sheetDraft.add(slug);
        }
        updateSheetChips();
    });

    sheetClear.addEventListener('click', () => {
        sheetDraft.clear();
        updateSheetChips();
    });

    document.getElementById('sheetClose').addEventListener('click', () => UI.closeOverlay(overlay));
    document.getElementById('sheetCancel').addEventListener('click', () => UI.closeOverlay(overlay));
    document.getElementById('sheetApply').addEventListener('click', () => {
        if (!sheetDim) return;
        const appliedDim = sheetDim;
        filters[appliedDim] = Array.from(sheetDraft);
        currentPage = 1;
        combo = null;
        writeToUrl();
        renderFilterBar();
        UI.closeOverlay(overlay);
        const freshFilter = filterBar.querySelector(`[data-filter-dim="${appliedDim}"]`);
        if (window.Nav && freshFilter) Nav.focus(freshFilter, { scroll: false });
        loadResults({ keepFocusOn: 'filter' });
    });

    /* ------------------------------- Data fetch ---------------------------- */

    function detailFor(slug) {
        if (!slug) return Promise.resolve(null);
        if (detailCache.has(slug)) return detailCache.get(slug);
        const promise = API.getDetail(slug).catch(() => null);
        detailCache.set(slug, promise);
        if (detailCache.size > 260) {
            const firstKey = detailCache.keys().next().value;
            detailCache.delete(firstKey);
        }
        return promise;
    }

    async function mapLimit(list, limit, worker) {
        const results = new Array(list.length);
        let index = 0;
        async function runner() {
            while (index < list.length) {
                const i = index++;
                results[i] = await worker(list[i], i);
            }
        }
        const runners = [];
        const count = Math.min(limit, list.length);
        for (let i = 0; i < count; i++) runners.push(runner());
        await Promise.all(runners);
        return results;
    }

    async function fetchEndpointPage(dim, slugs, page) {
        if (API.whenReady) await API.whenReady();
        const results = await Promise.allSettled(
            slugs.map((slug) => API.getList(API.listPathByDim(dim, slug), page))
        );
        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        if (!fulfilled.length) {
            const reason = results.find((r) => r.status === 'rejected')?.reason;
            throw new Error((reason && reason.message) || 'Không tải được danh sách phim.');
        }
        const seen = new Set();
        const items = [];
        let totalPages = 1;
        let totalItems = 0;
        fulfilled.forEach((r) => {
            const res = r.value;
            totalPages = Math.max(totalPages, res.paginate.total_page || 1);
            totalItems += Number(res.paginate.total_items || res.items.length || 0);
            (res.items || []).forEach((m) => {
                if (!m || !m.slug || seen.has(m.slug)) return;
                seen.add(m.slug);
                items.push(m);
            });
        });
        return { items, totalPages, totalItems };
    }

    function comboKeyOf() {
        return JSON.stringify({
            category: filters.category.slice().sort(),
            country: filters.country.slice().sort(),
            year: filters.year,
            type: filters.type
        });
    }

    async function matchesConstraints(movie, primary) {
        if (!movie || !movie.slug) return false;

        if (filters.year.length && String(movie.year || '') !== String(filters.year[0])) return false;

        if (filters.type.length && primary !== 'type') {
            const wanted = filters.type[0];
            if (movie.movieType) {
                if (movie.movieType !== wanted) return false;
            } else {
                const detail = await detailFor(movie.slug);
                if (!detail || detail.movieType !== wanted) return false;
            }
        }

        const needCategory = filters.category.length > 0 && primary !== 'category';
        const needCountry = filters.country.length > 0 && primary !== 'country';

        if (needCategory || needCountry) {
            const detail = await detailFor(movie.slug);
            if (!detail) return false;
            if (needCategory) {
                const slugs = detail.categorySlugs || [];
                if (!filters.category.some((slug) => slugs.includes(slug))) return false;
            }
            if (needCountry) {
                const slugs = detail.countrySlugs || [];
                if (!filters.country.some((slug) => slugs.includes(slug))) return false;
            }
        }
        return true;
    }

    async function chooseComboPrimary(c) {
        if (c.primary) return c.primary;
        const dims = activeDims();
        const infos = await Promise.all(dims.map(async (dim) => {
            try {
                const res = await fetchEndpointPage(dim, filters[dim], 1);
                return { dim, res };
            } catch (error) {
                return { dim, error };
            }
        }));
        const ok = infos.filter((info) => info.res);
        if (!ok.length) {
            const firstError = infos.find((info) => info.error);
            throw (firstError && firstError.error) || new Error('Không tải được danh sách phim.');
        }
        // Quét từ bộ lọc có ít phim nhất để giảm số trang phải kiểm tra.
        ok.sort((a, b) => {
            const itemsA = Number(a.res.totalItems) || 0;
            const itemsB = Number(b.res.totalItems) || 0;
            if (itemsA !== itemsB) return itemsA - itemsB;
            return (Number(a.res.totalPages) || 1) - (Number(b.res.totalPages) || 1);
        });
        c.primary = ok[0].dim;
        c.prefetch = ok[0].res;
        return c.primary;
    }

    async function ensureComboMatches(key, target) {
        if (!combo || combo.key !== key) {
            combo = {
                key,
                primary: null,
                prefetch: null,
                matches: [],
                candidateSeen: new Set(),
                scannedPages: 0,
                totalPages: 1,
                done: false,
                reachedCap: false
            };
        }
        const c = combo;
        const primary = await chooseComboPrimary(c);
        if (combo !== c) return c;
        const primarySlugs = filters[primary];

        while (c.matches.length < target && !c.done && !c.reachedCap) {
            const nextPage = c.scannedPages + 1;
            if (nextPage > MAX_SCAN_PAGES) {
                c.reachedCap = true;
                break;
            }
            let res;
            if (nextPage === 1 && c.prefetch) {
                res = c.prefetch;
                c.prefetch = null;
            } else {
                res = await fetchEndpointPage(primary, primarySlugs, nextPage);
            }
            if (combo !== c) return c;
            c.totalPages = res.totalPages || 1;
            if (nextPage > c.totalPages) {
                c.done = true;
                break;
            }
            const fresh = [];
            (res.items || []).forEach((m) => {
                if (!m || !m.slug || c.candidateSeen.has(m.slug)) return;
                c.candidateSeen.add(m.slug);
                fresh.push(m);
            });
            c.scannedPages = nextPage;
            if (!fresh.length) {
                if (nextPage >= c.totalPages || !res.items || !res.items.length) c.done = true;
                continue;
            }
            const checks = await mapLimit(fresh, 6, (movie) => matchesConstraints(movie, primary));
            if (combo !== c) return c;
            fresh.forEach((movie, i) => {
                if (checks[i]) c.matches.push(movie);
            });
            if (nextPage >= c.totalPages) c.done = true;
        }
        return c;
    }

    /* --------------------------------- Render ------------------------------ */

    function setNotice(html, type) {
        if (!html) {
            noticeBox.className = 'notice hidden';
            noticeBox.innerHTML = '';
            return;
        }
        noticeBox.className = `notice${type === 'error' ? ' is-error' : ''}`;
        noticeBox.innerHTML = `${UI.icon(type === 'error' ? 'warning' : 'info')}<span>${html}</span>`;
    }

    function updatePager({ page, totalPages, hasMore }) {
        const canPrev = page > 1;
        const canNext = hasMore;
        prevBtn.disabled = !canPrev;
        nextBtn.disabled = !canNext;
        if (typeof totalPages === 'number' && Number.isFinite(totalPages)) {
            pageInfo.textContent = `Trang ${page} / ${Math.max(1, totalPages)}`;
        } else {
            pageInfo.textContent = `Trang ${page}`;
        }
        // Nếu focus đang ở nút vừa bị disable, chuyển sang nút còn lại.
        if (!loadingResults && window.Nav && Nav.current === prevBtn && prevBtn.disabled && !nextBtn.disabled) Nav.focus(nextBtn, { scroll: false });
        if (!loadingResults && window.Nav && Nav.current === nextBtn && nextBtn.disabled && !prevBtn.disabled) Nav.focus(prevBtn, { scroll: false });
    }

    function renderGrid(items) {
        if (!items || !items.length) {
            grid.innerHTML = Card.emptyState({
                icon: 'film',
                title: 'Không tìm thấy phim phù hợp',
                message: 'Hãy thử bỏ bớt một vài bộ lọc để có thêm kết quả.',
                actionLabel: 'Xóa bộ lọc',
                actionAttr: 'data-empty-clear'
            });
            grid.querySelector('[data-empty-clear]')?.addEventListener('click', () => {
                DIM_ORDER.forEach((dim) => { filters[dim] = []; });
                currentPage = 1;
                combo = null;
                writeToUrl();
                renderFilterBar();
                loadResults({ keepFocusOn: 'grid' });
            });
            return;
        }
        grid.innerHTML = items.map((m) => Card.posterCard(m, {})).join('');
    }

    function skeletonGrid() {
        grid.innerHTML = Card.skeletonCards(10);
    }

    function restoreFocusIfLost(prefer = 'filter') {
        if (!window.Nav) return;
        if (Nav.current && Nav.current.isConnected && Nav.isVisible(Nav.current)) return;
        if (prefer === 'grid') {
            const firstCard = grid.querySelector('.poster-card');
            if (firstCard && Nav.focus(firstCard, { scroll: false })) return;
            if (prevBtn && !prevBtn.disabled && Nav.focus(prevBtn, { scroll: false })) return;
        }
        const filter = filterBar.querySelector('.filter-btn');
        if (filter && Nav.focus(filter, { scroll: false })) return;
        Nav.ensureFocus();
    }

    async function loadResults(options = {}) {
        const seq = ++requestSeq;
        loadingResults = true;
        const dims = activeDims();
        setNotice('');
        updatePager({ page: currentPage, totalPages: null, hasMore: false });
        meta.textContent = 'Đang tải danh sách phim…';
        skeletonGrid();
        // Giữ phần tử đang focus nếu nó không nằm trong grid (tránh giật focus khi phân trang).
        const focusedBefore = window.Nav ? Nav.current : null;
        if (focusedBefore && grid.contains(focusedBefore)) {
            // focus đang ở card cũ, sẽ bị thay thế → chuyển tạm về nút phân trang / filter
            const fallback = (!prevBtn.disabled && prevBtn) || nextBtn || filterBar.querySelector('.filter-btn');
            if (fallback && window.Nav) Nav.focus(fallback, { scroll: false });
        }

        try {
            if (!dims.length) {
                const res = await API.getNew(currentPage);
                if (seq !== requestSeq) return;
                renderGrid(res.items);
                const totalPages = res.paginate.total_page || 1;
                setNotice('');
                meta.innerHTML = `Phim mới cập nhật • <strong>${Number(res.paginate.total_items || 0).toLocaleString('vi-VN')}</strong> phim`;
                updatePager({ page: currentPage, totalPages, hasMore: currentPage < totalPages });
            } else if (dims.length === 1) {
                const dim = dims[0];
                const res = await fetchEndpointPage(dim, filters[dim], currentPage);
                if (seq !== requestSeq) return;
                renderGrid(res.items);
                const label = dims.map((d) => filters[d].map((slug) => optionName(d, slug)).join(', ')).join(' • ');
                const totalLabel = res.totalItems ? ` • khoảng <strong>${res.totalItems.toLocaleString('vi-VN')}</strong> phim` : '';
                meta.innerHTML = `${esc(label)}${totalLabel}`;
                setNotice('');
                updatePager({ page: currentPage, totalPages: res.totalPages, hasMore: currentPage < res.totalPages });
            } else {
                const key = comboKeyOf();
                const target = currentPage * PAGE_SIZE;
                meta.innerHTML = 'Đang lọc kết hợp nhiều tiêu chí…';
                const c = await ensureComboMatches(key, target);
                if (seq !== requestSeq) return;
                const start = (currentPage - 1) * PAGE_SIZE;
                const pageItems = c.matches.slice(start, start + PAGE_SIZE);
                renderGrid(pageItems);
                const knownPages = Math.max(1, Math.ceil(c.matches.length / PAGE_SIZE));
                const hasMore = !c.done && !c.reachedCap ? true : c.matches.length > currentPage * PAGE_SIZE;
                updatePager({
                    page: currentPage,
                    totalPages: hasMore && !c.done && !c.reachedCap ? undefined : knownPages,
                    hasMore
                });
                if (!c.done && !c.reachedCap) {
                    pageInfo.textContent = `Trang ${currentPage} / ${Math.max(knownPages, currentPage)}…`;
                }
                meta.innerHTML = `Kết quả lọc kết hợp • tìm thấy <strong>${c.matches.length}</strong> phim trong <strong>${c.scannedPages}</strong> trang đã quét`;
                if (c.reachedCap) {
                    const limitNote = `Đã quét tối đa ${MAX_SCAN_PAGES} trang từ bộ lọc chính để tìm phim khớp tất cả tiêu chí. Hãy thêm hoặc đổi bộ lọc để có thêm kết quả.`;
                    setNotice(hasMore && pageItems.length ? limitNote : `${limitNote} Hiện tìm thấy ${c.matches.length} phim phù hợp.`, 'info');
                } else if (dims.includes('category') && dims.includes('country')) {
                    setNotice('Kết hợp Thể loại và Quốc gia cần kiểm tra từng phim, nên kết quả được quét theo từng trang. Nếu thiếu phim, hãy thử lọc riêng từng tiêu chí.', 'info');
                } else {
                    setNotice('');
                }
                // Nếu trang hiện tại vượt quá số kết quả (ví dụ đổi bộ lọc → URL page cũ), lùi về trang cuối.
                if (!pageItems.length && currentPage > 1) {
                    currentPage = Math.max(1, knownPages);
                    writeToUrl();
                    if (seq === requestSeq) loadResults(options);
                    return;
                }
            }
        } catch (err) {
            if (seq !== requestSeq) return;
            console.warn('Lỗi tải Khám phá:', err);
            meta.textContent = '';
            setNotice('');
            grid.innerHTML = Card.errorState(err.message || 'Không tải được danh sách phim.');
            grid.querySelector('[data-retry]')?.addEventListener('click', () => loadResults());
            loadingResults = false;
            updatePager({ page: currentPage, totalPages: null, hasMore: false });
            restoreFocusIfLost('filter');
            return;
        }

        if (seq === requestSeq) {
            loadingResults = false;
            if (currentPage > 1) {
                // Cuộn lên đầu danh sách nhưng vẫn giữ focus ở thanh phân trang.
                const focused = window.Nav ? Nav.current : null;
                const keepFocus = focused && (focused === prevBtn || focused === nextBtn);
                try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
                if (keepFocus && focused && focused.isConnected && window.Nav) Nav.focus(focused, { scroll: false });
            }
            restoreFocusIfLost(options.keepFocusOn === 'grid' ? 'grid' : 'filter');
        }
    }

    prevBtn.addEventListener('click', () => {
        if (currentPage <= 1) return;
        currentPage -= 1;
        writeToUrl();
        loadResults();
    });

    nextBtn.addEventListener('click', () => {
        if (nextBtn.disabled) return;
        currentPage += 1;
        writeToUrl();
        loadResults();
    });

    /* --------------------------------- Init -------------------------------- */

    readFromUrl();
    renderFilterBar();
    loadResults().then(() => {
        if (window.Nav && (!Nav.current || !Nav.current.isConnected)) {
            restoreFocusIfLost('filter');
        }
    });

    window.TVPage = {};
})();
