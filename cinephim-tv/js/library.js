/* CinePhim TV - Thư viện: xem tiếp, yêu thích, đã ghim, ghi chú thời gian */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;
    const TABS = ['history', 'favorites', 'pinned', 'notes'];
    const tabsEl = document.getElementById('libraryTabs');
    const syncBar = document.getElementById('syncBar');
    const content = document.getElementById('libraryContent');

    const noteEditOverlay = document.getElementById('noteEditOverlay');
    const editEpisode = document.getElementById('editNoteEpisode');
    const editText = document.getElementById('editNoteText');
    const editError = document.getElementById('editNoteError');
    const editSub = document.getElementById('noteEditSub');
    const editSave = document.getElementById('editNoteSave');
    const editCancel = document.getElementById('editNoteCancel');
    const editClose = document.getElementById('noteEditClose');

    let activeTab = 'history';
    let editingNoteId = null;
    let renderScheduled = null;

    window.TVPage = {};

    function countOf(tab) {
        const st = Store.state;
        if (tab === 'history') return (st.watchHistory || []).length;
        if (tab === 'favorites') return (st.favorites || []).length;
        if (tab === 'pinned') return (st.pinnedMovies || []).length;
        if (tab === 'notes') return (st.watchTimeNotes || []).length;
        return 0;
    }

    function readUrl() {
        const tab = new URLSearchParams(window.location.search).get('tab');
        if (tab && TABS.includes(tab)) activeTab = tab;
        else activeTab = 'history';
    }

    function writeUrl() {
        const url = window.location.pathname + (activeTab !== 'history' ? '?tab=' + encodeURIComponent(activeTab) : '');
        try { window.history.replaceState(null, '', url); } catch (err) { /* ignore */ }
    }

    function renderTabs() {
        tabsEl.querySelectorAll('[data-tab]').forEach((btn) => {
            const tab = btn.getAttribute('data-tab');
            const active = tab === activeTab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', String(active));
            const count = btn.querySelector('[data-count]');
            if (count) count.textContent = String(countOf(tab));
        });
    }

    function renderSyncBar() {
        const user = Store.state.user;
        const syncing = !!Store.state.syncing;
        if (user) {
            syncBar.innerHTML = `
                <span class="sync-bar-text"><span class="sync-dot${syncing ? ' is-off' : ''}"></span>
                    <span>${syncing ? 'Đang đồng bộ dữ liệu từ Firebase…' : 'Đã đăng nhập'} <strong style="color:var(--text)">${esc(user.email || '')}</strong>${syncing ? '' : ' • đồng bộ với web &amp; mobile CinePhim'}</span>
                </span>
                <button type="button" class="btn btn-secondary btn-sm" data-sync-action="account">${UI.icon('user')}<span>Tài khoản</span></button>`;
        } else {
            syncBar.innerHTML = `
                <span class="sync-bar-text"><span class="sync-dot is-off"></span>
                    <span>Chế độ khách: dữ liệu chỉ lưu trên thiết bị này. Đăng nhập để đồng bộ với web &amp; mobile.</span>
                </span>
                <button type="button" class="btn btn-primary btn-sm" data-sync-action="login">${UI.icon('login')}<span>Đăng nhập</span></button>`;
        }
    }

    syncBar.addEventListener('click', (event) => {
        if (event.target.closest('[data-sync-action]')) UI.openAccount();
    });

    // Tab Đã xem/Đã ghim: hỏi chuyển nguồn trước khi mở phim thuộc nguồn khác.
    content.addEventListener('click', (event) => {
        if (activeTab !== 'history' && activeTab !== 'pinned') return;
        UI.interceptSourceMismatch(event);
    }, true);

    tabsEl.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-tab]');
        if (!btn) return;
        const tab = btn.getAttribute('data-tab');
        if (!TABS.includes(tab) || tab === activeTab) return;
        activeTab = tab;
        writeUrl();
        renderTabs();
        renderContent();
    });

    /* ------------------------------ History tab ---------------------------- */

    function renderHistory() {
        const items = Store.state.watchHistory || [];
        if (!items.length) {
            return Card.emptyState({
                icon: 'clock',
                title: 'Chưa có lịch sử xem',
                message: 'Khi bạn bắt đầu xem một bộ phim, tiến độ sẽ được lưu tại đây để xem tiếp nhanh.',
                actionHref: 'browse.html',
                actionLabel: 'Khám phá phim'
            });
        }
        return `
            <div class="section-head" style="padding: 0.9rem var(--page-pad) 0; margin-bottom: 0">
                <span class="section-note">${items.length} phim đã xem gần đây</span>
                <button type="button" class="btn btn-danger btn-sm" data-action="clear-history">${UI.icon('trash')}<span>Xóa tất cả lịch sử</span></button>
            </div>
            <div class="lib-list">
                ${items.map((item) => {
                    const title = item.movieTitle || item.movieSlug;
                    const poster = item.poster_url || item.thumb_url || '';
                    const meta = [];
                    if (item.episodeName) meta.push(esc(item.episodeName));
                    if (item.serverName) meta.push(esc(item.serverName));
                    if (item.year) meta.push(esc(item.year));
                    if (item.watchedAt) meta.push(window.formatWatchTime(item.watchedAt));
                    return `
                        <div class="lib-item">
                            <a class="lib-poster" href="movie.html?slug=${encodeURIComponent(item.movieSlug)}" tabindex="-1" aria-hidden="true">
                                <img src="${esc(poster)}" alt="" loading="lazy" onerror="imgFallback(this)">
                            </a>
                            <div class="lib-info">
                                <a class="lib-title" href="movie.html?slug=${encodeURIComponent(item.movieSlug)}">${esc(title)}</a>
                                <div class="lib-meta">${meta.join(' • ')}</div>
                            </div>
                            <div class="lib-actions">
                                <a class="btn btn-primary btn-sm" href="movie.html?slug=${encodeURIComponent(item.movieSlug)}">${UI.icon('play')}<span>Xem tiếp</span></a>
                                <button type="button" class="btn btn-secondary btn-sm" data-action="remove-history" data-slug="${esc(item.movieSlug)}" aria-label="Xóa khỏi lịch sử: ${esc(title)}">${UI.icon('trash')}<span>Xóa</span></button>
                            </div>
                        </div>`;
                }).join('')}
            </div>`;
    }

    /* ---------------------------- Favorites / pinned ----------------------- */

    function renderSavedList(kind) {
        const isFav = kind === 'favorites';
        const items = isFav ? (Store.state.favorites || []) : (Store.state.pinnedMovies || []);
        if (!items.length) {
            return Card.emptyState({
                icon: isFav ? 'heart' : 'pin',
                title: isFav ? 'Chưa có phim yêu thích' : 'Chưa có phim nào được ghim',
                message: isFav
                    ? 'Nhấn “Yêu thích” ở trang chi tiết phim để lưu lại những bộ phim bạn thích.'
                    : 'Nhấn “Ghim phim” ở trang chi tiết để truy cập nhanh từ Trang chủ và Thư viện.',
                actionHref: 'browse.html',
                actionLabel: 'Khám phá phim'
            });
        }
        return `
            <div class="section-head" style="padding: 0.9rem var(--page-pad) 0; margin-bottom: 0">
                <span class="section-note">${items.length} phim ${isFav ? 'đã yêu thích' : 'đã ghim'}</span>
            </div>
            <div class="lib-list">
                ${items.map((item) => {
                    const slug = item.slug || '';
                    const title = item.name || item.title || slug;
                    const poster = item.poster_url || item.thumb_url || '';
                    const meta = [];
                    if (item.year) meta.push(esc(item.year));
                    if (item.quality) meta.push(esc(item.quality));
                    if (item.current_episode) meta.push(esc(window.shortEpisodeLabel(item) || item.current_episode));
                    const timeField = isFav ? item.addedAt : item.pinnedAt;
                    if (timeField) meta.push('Đã lưu ' + window.formatWatchTime(timeField));
                    return `
                        <div class="lib-item">
                            <a class="lib-poster" href="movie.html?slug=${encodeURIComponent(slug)}" tabindex="-1" aria-hidden="true">
                                <img src="${esc(poster)}" alt="" loading="lazy" onerror="imgFallback(this)">
                            </a>
                            <div class="lib-info">
                                <a class="lib-title" href="movie.html?slug=${encodeURIComponent(slug)}">${esc(title)}</a>
                                <div class="lib-meta">${meta.join(' • ')}</div>
                            </div>
                            <div class="lib-actions">
                                <a class="btn btn-primary btn-sm" href="movie.html?slug=${encodeURIComponent(slug)}">${UI.icon('play')}<span>Xem phim</span></a>
                                <button type="button" class="btn btn-secondary btn-sm" data-action="${isFav ? 'remove-favorite' : 'remove-pinned'}" data-slug="${esc(slug)}" aria-label="${isFav ? 'Bỏ yêu thích' : 'Bỏ ghim'}: ${esc(title)}">${UI.icon(isFav ? 'heart' : 'pin')}<span>${isFav ? 'Bỏ yêu thích' : 'Bỏ ghim'}</span></button>
                            </div>
                        </div>`;
                }).join('')}
            </div>`;
    }

    /* ------------------------------- Notes tab ----------------------------- */

    function renderNotes() {
        const items = Store.state.watchTimeNotes || [];
        if (!items.length) {
            return Card.emptyState({
                icon: 'note',
                title: 'Chưa có ghi chú thời gian',
                message: 'Ghi lại tập đang xem và mốc thời gian đáng nhớ ở trang chi tiết phim để xem tiếp sau.',
                actionHref: 'browse.html',
                actionLabel: 'Chọn phim để ghi chú'
            });
        }
        return `
            <div class="section-head" style="padding: 0.9rem var(--page-pad) 0; margin-bottom: 0">
                <span class="section-note">${items.length} ghi chú</span>
            </div>
            <div class="lib-list">
                ${items.map((note) => {
                    const meta = [];
                    if (note.episodeNumber) meta.push(`Tập ${esc(note.episodeNumber)}`);
                    else meta.push('Không ghi tập');
                    if (note.updatedAt) meta.push('Cập nhật ' + window.formatWatchTime(note.updatedAt));
                    return `
                        <div class="lib-item">
                            <div class="lib-info">
                                <a class="lib-title" href="movie.html?slug=${encodeURIComponent(note.movieSlug || '')}">${esc(note.movieTitle || note.movieSlug || 'Phim')}</a>
                                <div class="lib-meta">${meta.join(' • ')}</div>
                                <div class="lib-note">${esc(note.note || '(không có nội dung)')}</div>
                            </div>
                            <div class="lib-actions">
                                <a class="btn btn-primary btn-sm" href="movie.html?slug=${encodeURIComponent(note.movieSlug || '')}">${UI.icon('play')}<span>Mở phim</span></a>
                                <button type="button" class="btn btn-secondary btn-sm" data-action="edit-note" data-id="${esc(note.id || '')}" aria-label="Sửa ghi chú: ${esc(note.movieTitle || '')}">${UI.icon('edit')}<span>Sửa</span></button>
                                <button type="button" class="btn btn-danger btn-sm" data-action="delete-note" data-id="${esc(note.id || '')}" aria-label="Xóa ghi chú: ${esc(note.movieTitle || '')}">${UI.icon('trash')}<span>Xóa</span></button>
                            </div>
                        </div>`;
                }).join('')}
            </div>`;
    }

    function renderContent() {
        if (activeTab === 'history') content.innerHTML = renderHistory();
        else if (activeTab === 'favorites' || activeTab === 'pinned') content.innerHTML = renderSavedList(activeTab);
        else content.innerHTML = renderNotes();
    }

    function renderAll({ keepFocus = true } = {}) {
        const wasInContent = !!(window.Nav && Nav.current && content.contains(Nav.current));
        renderTabs();
        renderSyncBar();
        renderContent();
        if (keepFocus && window.Nav) {
            if (wasInContent || !Nav.current || !Nav.current.isConnected) {
                const focused = wasInContent ? Nav.focusInitial(content) : false;
                if (!focused && (!Nav.current || !Nav.current.isConnected)) {
                    if (!Nav.focusInitial(content)) Nav.ensureFocus();
                }
            }
        }
    }

    function scheduleRender() {
        if (renderScheduled) clearTimeout(renderScheduled);
        renderScheduled = setTimeout(() => {
            renderScheduled = null;
            renderAll();
        }, 70);
    }

    document.addEventListener('store:change', scheduleRender);

    /* ------------------------------- Note editing -------------------------- */

    function openNoteEdit(note) {
        if (!note) return;
        editingNoteId = note.id;
        editEpisode.value = note.episodeNumber || '';
        editText.value = note.note || '';
        editError.textContent = '';
        editSub.textContent = note.movieTitle ? `Phim: ${note.movieTitle}` : 'Cập nhật ghi chú thời gian.';
        UI.openOverlay(noteEditOverlay, { initialFocus: '#editNoteEpisode' });
    }

    async function saveNoteEdit() {
        if (!editingNoteId) return;
        const epValue = editEpisode.value.trim();
        const textValue = editText.value.trim();
        editError.textContent = '';
        editSave.disabled = true;
        try {
            await Store.updateNoteById(editingNoteId, { episodeNumber: epValue, note: textValue });
            const id = editingNoteId;
            editingNoteId = null;
            UI.closeOverlay(noteEditOverlay);
            UI.toast(epValue || textValue ? 'Đã lưu ghi chú.' : 'Đã xóa ghi chú.', 'success', 1800);
        } catch (err) {
            console.warn('Lỗi sửa ghi chú:', err);
            editError.textContent = 'Không lưu được ghi chú: ' + (err.message || 'vui lòng thử lại.');
        } finally {
            editSave.disabled = false;
        }
    }

    editSave.addEventListener('click', saveNoteEdit);
    editCancel.addEventListener('click', () => { editingNoteId = null; UI.closeOverlay(noteEditOverlay); });
    editClose.addEventListener('click', () => { editingNoteId = null; UI.closeOverlay(noteEditOverlay); });

    /* --------------------------- Content action clicks --------------------- */

    content.addEventListener('click', async (event) => {
        const btn = event.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-action');
        const slug = btn.getAttribute('data-slug');

        if (action === 'clear-history') {
            const ok = await UI.confirm({
                title: 'Xóa tất cả lịch sử xem?',
                message: 'Toàn bộ lịch sử xem phim sẽ bị xóa. Bạn có chắc không?',
                confirmText: 'Xóa tất cả',
                cancelText: 'Giữ lại',
                danger: true
            });
            if (!ok) return;
            try {
                await Store.clearHistory();
                UI.toast('Đã xóa lịch sử xem.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi xóa lịch sử:', err);
                UI.toast('Không xóa được lịch sử. Vui lòng thử lại.', 'error');
            }
            return;
        }

        if (action === 'remove-history' && slug) {
            try {
                await Store.removeHistory(slug);
                UI.toast('Đã xóa khỏi lịch sử xem.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi xóa lịch sử:', err);
                UI.toast('Không xóa được. Vui lòng thử lại.', 'error');
            }
            return;
        }

        if (action === 'remove-favorite' && slug) {
            try {
                await Store.removeFavorite(slug);
                UI.toast('Đã bỏ yêu thích.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi bỏ yêu thích:', err);
                UI.toast('Không cập nhật được. Vui lòng thử lại.', 'error');
            }
            return;
        }

        if (action === 'remove-pinned' && slug) {
            try {
                await Store.removePinned(slug);
                UI.toast('Đã bỏ ghim phim.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi bỏ ghim:', err);
                UI.toast('Không cập nhật được. Vui lòng thử lại.', 'error');
            }
            return;
        }

        if (action === 'edit-note') {
            const id = btn.getAttribute('data-id');
            const note = (Store.state.watchTimeNotes || []).find((n) => n.id === id);
            if (note) openNoteEdit(note);
            else UI.toast('Không tìm thấy ghi chú.', 'error');
            return;
        }

        if (action === 'delete-note') {
            const id = btn.getAttribute('data-id');
            const note = (Store.state.watchTimeNotes || []).find((n) => n.id === id);
            const ok = await UI.confirm({
                title: 'Xóa ghi chú?',
                message: note && note.movieTitle ? `Ghi chú của phim “${note.movieTitle}” sẽ bị xóa.` : 'Ghi chú này sẽ bị xóa.',
                confirmText: 'Xóa ghi chú',
                cancelText: 'Giữ lại',
                danger: true
            });
            if (!ok) return;
            try {
                await Store.deleteNoteById(id);
                UI.toast('Đã xóa ghi chú.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi xóa ghi chú:', err);
                UI.toast('Không xóa được ghi chú. Vui lòng thử lại.', 'error');
            }
        }
    });

    /* ---------------------------------- Init -------------------------------- */

    readUrl();
    renderAll({ keepFocus: false });
    setTimeout(() => {
        if (window.Nav && (!Nav.current || !Nav.current.isConnected)) {
            const activeTabBtn = tabsEl.querySelector('.tab-btn.is-active');
            if (activeTabBtn) Nav.focus(activeTabBtn, { scroll: false });
            else Nav.ensureFocus();
        }
    }, 0);
})();
