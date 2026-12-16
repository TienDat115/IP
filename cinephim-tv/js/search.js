/* CinePhim TV - Tìm kiếm phim: bàn phím ảo, lịch sử gần đây, phân trang */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;
    const input = document.getElementById('searchInput');
    const searchField = document.getElementById('searchField');
    const openBtn = document.getElementById('searchOpenBtn');
    const clearBtn = document.getElementById('searchClear');
    const recentRow = document.getElementById('recentRow');
    const suggestRow = document.getElementById('suggestRow');
    const meta = document.getElementById('searchMeta');
    const grid = document.getElementById('searchGrid');
    const pagination = document.getElementById('searchPagination');
    const prevBtn = document.getElementById('searchPrev');
    const nextBtn = document.getElementById('searchNext');
    const pageInfo = document.getElementById('searchPageInfo');

    let keyword = '';
    let currentPage = 1;
    let totalPages = 1;
    let requestSeq = 0;
    let loadingResults = false;
    let lastFocused = null;

    /* ------------------------------- URL helpers --------------------------- */

    function writeUrl() {
        const params = new URLSearchParams();
        if (keyword) params.set('q', keyword);
        if (currentPage > 1) params.set('page', String(currentPage));
        const qs = params.toString();
        try { window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '')); } catch (err) { /* ignore */ }
    }

    function readUrl() {
        const params = new URLSearchParams(window.location.search);
        const q = (params.get('q') || '').trim();
        const p = parseInt(params.get('page') || '1', 10);
        keyword = q;
        currentPage = Number.isFinite(p) && p > 0 ? p : 1;
        input.value = q;
        updateClear();
    }

    /* ----------------------------- Search keyboard ------------------------- */

    function openSearchKeyboard() {
        const before = input.value;
        VirtualKeyboard.open({
            input,
            value: before,
            title: 'Tìm phim',
            placeholder: 'Nhập tên phim cần tìm…',
            mode: 'alpha',
            maxLength: 80,
            onChange: (value) => {
                updateClear();
            },
            onDone: (value) => {
                const q = String(value || '').trim();
                if (!q) {
                    UI.toast('Vui lòng nhập tên phim cần tìm.', 'info');
                    return;
                }
                runSearch(q, 1, { addRecent: true });
            },
            onCancel: () => {
                // Bấm Back để hủy: khôi phục lại từ khóa trước khi mở bàn phím.
                input.value = before;
                updateClear();
            }
        });
    }

    function updateClear() {
        if (clearBtn) clearBtn.hidden = !input.value;
    }

    // Chặn handler mở bàn phím mặc định của UI để dùng bàn phím có onDone riêng.
    searchField.addEventListener('click', (event) => {
        if (event.target.closest('#searchClear')) return;
        event.stopPropagation();
        openSearchKeyboard();
    }, true);

    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            const q = input.value.trim();
            if (q) runSearch(q, 1, { addRecent: true });
            else openSearchKeyboard();
        }
    });

    openBtn.addEventListener('click', openSearchKeyboard);

    clearBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        keyword = '';
        currentPage = 1;
        input.value = '';
        updateClear();
        writeUrl();
        requestSeq++;
        showInitialState();
        if (window.Nav) Nav.focus(input, { scroll: false });
    });

    /* ------------------------------- Recent UI ----------------------------- */

    function renderRecent() {
        const recent = Store.state.recentSearches || [];
        if (!recent.length) {
            recentRow.hidden = true;
            recentRow.innerHTML = '';
            return;
        }
        recentRow.hidden = false;
        recentRow.innerHTML = `
            <span class="chip-row-label">Tìm gần đây:</span>
            ${recent.map((q) => `<button type="button" class="chip" data-recent="${esc(q)}">${UI.icon('clock')}<span>${esc(q)}</span></button>`).join('')}
            <button type="button" class="btn btn-ghost btn-sm" id="clearRecent">${UI.icon('trash')}<span>Xóa lịch sử</span></button>`;
    }

    recentRow.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-recent]');
        if (chip) {
            runSearch(chip.getAttribute('data-recent'), 1, { addRecent: true });
            return;
        }
        if (event.target.closest('#clearRecent')) {
            Store.clearRecentSearches();
            UI.toast('Đã xóa lịch sử tìm kiếm.', 'success', 1800);
            if (window.Nav && (!Nav.current || !Nav.current.isConnected)) Nav.focus(input, { scroll: false });
        }
    });

    document.addEventListener('store:change', (event) => {
        const detail = event.detail || {};
        if (!detail.reason || detail.reason === 'recentSearches') renderRecent();
    });

    suggestRow.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-suggest]');
        if (!chip) return;
        runSearch(chip.getAttribute('data-suggest'), 1, { addRecent: true });
    });

    /* --------------------------------- Pager ------------------------------- */

    function updatePager({ page, total, hasMore }) {
        prevBtn.disabled = page <= 1;
        nextBtn.disabled = !hasMore;
        pageInfo.textContent = `Trang ${page}${total ? ' / ' + total : ''}`;
        if (!loadingResults && window.Nav && Nav.current === prevBtn && prevBtn.disabled && !nextBtn.disabled) Nav.focus(nextBtn, { scroll: false });
        if (!loadingResults && window.Nav && Nav.current === nextBtn && nextBtn.disabled && !prevBtn.disabled) Nav.focus(prevBtn, { scroll: false });
    }

    function renderInitialState() {
        grid.innerHTML = Card.emptyState({
            icon: 'search',
            title: 'Tìm kiếm phim yêu thích',
            message: 'Nhấn OK vào ô tìm kiếm hoặc nút Bàn phím để nhập tên phim. Bạn cũng có thể chọn từ khóa gợi ý hoặc tìm gần đây.',
            actionLabel: 'Mở bàn phím',
            actionAttr: 'data-open-keyboard'
        });
        grid.querySelector('[data-open-keyboard]')?.addEventListener('click', openSearchKeyboard);
    }

    function showInitialState() {
        renderInitialState();
        meta.innerHTML = '';
        pagination.hidden = true;
        totalPages = 1;
    }

    function showEmptyResults(q) {
        grid.innerHTML = Card.emptyState({
            icon: 'film',
            title: `Không tìm thấy phim cho “${q}”`,
            message: 'Hãy thử từ khóa ngắn hơn, không dấu hoặc kiểm tra lại chính tả tên phim.',
            actionLabel: 'Nhập từ khóa khác',
            actionAttr: 'data-open-keyboard'
        });
        grid.querySelector('[data-open-keyboard]')?.addEventListener('click', openSearchKeyboard);
    }

    /* -------------------------------- Search ------------------------------- */

    async function runSearch(q, page = 1, options = {}) {
        const value = String(q || '').trim();
        if (!value) return;
        keyword = value;
        currentPage = page;
        input.value = value;
        updateClear();
        writeUrl();

        const seq = ++requestSeq;
        loadingResults = true;
        meta.textContent = 'Đang tìm kiếm…';
        pagination.hidden = true;
        grid.innerHTML = Card.skeletonCards(10);
        const focusedBefore = window.Nav ? Nav.current : null;
        if (focusedBefore && grid.contains(focusedBefore)) {
            if (window.Nav && input) Nav.focus(input, { scroll: false });
        }

        try {
            const res = await API.search(value, page);
            if (seq !== requestSeq) return;
            const items = res.items || [];
            const total = res.paginate.total_items || 0;
            totalPages = res.paginate.total_page || 1;
            if (!items.length) {
                showEmptyResults(value);
                meta.innerHTML = `Không có kết quả cho <strong>“${esc(value)}”</strong>`;
                pagination.hidden = true;
            } else {
                grid.innerHTML = items.map((m) => Card.posterCard(m, {})).join('');
                meta.innerHTML = `Tìm thấy <strong>${total.toLocaleString('vi-VN')}</strong> phim cho <strong>“${esc(value)}”</strong>`;
                pagination.hidden = false;
                loadingResults = false;
                updatePager({ page, total: totalPages, hasMore: page < totalPages });
            }
            if (options.addRecent !== false && page === 1) {
                Store.addRecentSearch(value);
                renderRecent();
            }
            if (window.Nav && (!Nav.current || !Nav.current.isConnected)) {
                Nav.ensureFocus();
            }
        } catch (err) {
            if (seq !== requestSeq) return;
            console.warn('Lỗi tìm kiếm:', err);
            meta.textContent = '';
            pagination.hidden = true;
            grid.innerHTML = Card.errorState(err.message || 'Không thể tìm kiếm lúc này.');
            grid.querySelector('[data-retry]')?.addEventListener('click', () => runSearch(keyword, currentPage, { addRecent: false }));
            if (window.Nav && (!Nav.current || !Nav.current.isConnected)) Nav.ensureFocus();
        } finally {
            if (seq === requestSeq) loadingResults = false;
        }
    }

    prevBtn.addEventListener('click', () => {
        if (currentPage <= 1) return;
        runSearch(keyword, currentPage - 1, { addRecent: false });
    });

    nextBtn.addEventListener('click', () => {
        if (nextBtn.disabled) return;
        runSearch(keyword, currentPage + 1, { addRecent: false });
    });

    /* --------------------------------- Init -------------------------------- */

    renderRecent();
    readUrl();
    if (keyword) {
        runSearch(keyword, currentPage, { addRecent: false });
        if (window.Nav) Nav.focus(input, { scroll: false });
    } else {
        showInitialState();
        // Đặt focus ban đầu vào ô tìm kiếm.
        setTimeout(() => {
            if (window.Nav && (!Nav.current || !Nav.current.isConnected)) Nav.focus(input, { scroll: false });
        }, 0);
    }

    window.TVPage = {};
})();
