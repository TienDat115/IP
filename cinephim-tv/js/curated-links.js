/* CinePhim TV - Link cố định: danh sách link chia sẻ + ghi chú giờ xem (local/Cloud) */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;

    const listEl = document.getElementById('curatedList');
    const actionsEl = document.getElementById('curatedActions');
    const noticeEl = document.getElementById('curatedNotice');

    const linkOverlay = document.getElementById('linkOverlay');
    const linkFormTitle = document.getElementById('linkFormTitle');
    const linkTitleInput = document.getElementById('linkTitle');
    const linkSourceInput = document.getElementById('linkSource');
    const linkUrlInput = document.getElementById('linkUrl');
    const linkError = document.getElementById('linkError');
    const linkSave = document.getElementById('linkSave');

    const timeOverlay = document.getElementById('timeOverlay');
    const timeTitle = document.getElementById('timeTitle');
    const timeSub = document.getElementById('timeSub');
    const timeInput = document.getElementById('timeInput');
    const timeError = document.getElementById('timeError');
    const timeSave = document.getElementById('timeSave');

    let links = [];
    let editingId = null;
    let timeLink = null;
    let loadSeq = 0;
    let lastLogged = null;
    let authUiLogged = null;

    window.TVPage = {};

    function safeUrl(raw) {
        const value = String(raw || '').trim();
        return /^https?:\/\//i.test(value) ? value : '';
    }

    function restoreFocus(extra) {
        if (!window.Nav) return;
        if (Nav.current && Nav.current.isConnected && Nav.isVisible(Nav.current)) return;
        const candidates = [
            extra,
            document.getElementById('addCurated'),
            noticeEl.querySelector('button'),
            listEl.querySelector('a[href], button:not([disabled])'),
            document.querySelector('.nav-link.is-active')
        ];
        for (const el of candidates) {
            if (el && Nav.focus(el, { scroll: false })) return;
        }
        Nav.ensureFocus();
    }

    /* ------------------------------- Render UI ----------------------------- */

    function renderAuthUi() {
        const logged = Store.isLoggedIn();
        if (logged === authUiLogged) return;
        authUiLogged = logged;
        if (logged) {
            actionsEl.innerHTML = `<button type="button" class="btn btn-primary" id="addCurated">${UI.icon('plus')}<span>Thêm link</span></button>`;
            noticeEl.innerHTML = '';
        } else {
            actionsEl.innerHTML = '';
            noticeEl.innerHTML = `
                <div class="notice" style="margin: 0.85rem var(--page-pad) 0; align-items: center">
                    ${UI.icon('info')}
                    <span style="flex: 1 1 auto">Bạn đang xem ở chế độ khách. Đăng nhập để thêm, sửa hoặc xóa link cố định. Ghi chú giờ xem vẫn được lưu trên thiết bị.</span>
                    <button type="button" class="btn btn-primary btn-sm" data-notice-action="login">${UI.icon('login')}<span>Đăng nhập</span></button>
                </div>`;
        }
    }

    function linkCard(link) {
        const id = link.id || '';
        const url = safeUrl(link.url);
        const time = link.url ? Store.getCuratedTime(link.url) : '';
        const canEdit = Store.isLoggedIn();
        return `
            <div class="info-card" data-link-id="${esc(id)}" style="--card-color: var(--gold)">
                <div class="info-head">
                    <div style="min-width: 0">
                        <div class="info-title">${esc(link.title || 'Không tiêu đề')}</div>
                        ${link.source ? `<div class="info-tagline">${esc(link.source)}</div>` : ''}
                    </div>
                    ${time ? `<span class="time-badge">${UI.icon('clock')}<span>${esc(time)}</span></span>` : ''}
                </div>
                ${link.url ? `<div class="info-url">${esc(link.url)}</div>` : ''}
                <div class="info-actions">
                    ${url ? `<a class="btn btn-primary btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${UI.icon('external')}<span>Mở link</span></a>` : ''}
                    <button type="button" class="btn btn-secondary btn-sm" data-action="time" data-id="${esc(id)}">${UI.icon('clock')}<span>${time ? 'Sửa giờ xem' : 'Ghi chú giờ'}</span></button>
                    ${canEdit ? `
                        <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${esc(id)}">${UI.icon('edit')}<span>Sửa</span></button>
                        <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${esc(id)}">${UI.icon('trash')}<span>Xóa</span></button>` : ''}
                </div>
            </div>`;
    }

    function renderList(extraFocus) {
        const hadFocusInList = !!(window.Nav && Nav.current && listEl.contains(Nav.current));
        if (!links.length) {
            const logged = Store.isLoggedIn();
            listEl.innerHTML = `<div style="grid-column: 1 / -1">${Card.emptyState({
                icon: 'link',
                title: 'Chưa có link cố định nào',
                message: logged ? 'Nhấn “Thêm link” để chia sẻ đường link xem phim đầu tiên.' : 'Đăng nhập để thêm link cố định đầu tiên cho mọi người cùng xem.',
                actionLabel: logged ? 'Thêm link' : 'Đăng nhập',
                actionAttr: `data-action="${logged ? 'add' : 'login'}"`
            })}</div>`;
        } else {
            listEl.innerHTML = links.map(linkCard).join('');
        }
        if (hadFocusInList || (window.Nav && (!Nav.current || !Nav.current.isConnected))) restoreFocus(extraFocus);
    }

    function renderLoadError(message) {
        listEl.innerHTML = `<div style="grid-column: 1 / -1">${Card.errorState(message || 'Không tải được danh sách link cố định.', 'data-action="retry"')}</div>`;
        restoreFocus();
    }

    /* -------------------------------- Load links --------------------------- */

    async function loadLinks() {
        const db = Store.getFirestore();
        if (!db) {
            renderLoadError('Chưa kết nối được Firebase. Vui lòng kiểm tra Internet rồi thử lại.');
            return;
        }
        const seq = ++loadSeq;
        if (!links.length) {
            listEl.innerHTML = '<div style="grid-column: 1 / -1" class="empty-state"><p>Đang tải danh sách link cố định…</p></div>';
        }
        try {
            const snap = await db.collection('curatedLinks').get();
            if (seq !== loadSeq) return;
            links = [];
            snap.forEach((doc) => links.push(Object.assign({ id: doc.id }, doc.data())));
            links.sort((a, b) => window.toMillis(b.addedAt) - window.toMillis(a.addedAt));
            renderList();
        } catch (err) {
            if (seq !== loadSeq) return;
            console.warn('Không tải được link cố định:', err);
            renderLoadError(err.message || 'Không tải được danh sách link cố định.');
        }
    }

    /* ------------------------------ Link form ------------------------------ */

    function openLinkForm(link) {
        if (!Store.isLoggedIn()) {
            UI.toast('Vui lòng đăng nhập để thực hiện.', 'info');
            UI.openAccount();
            return;
        }
        editingId = link && link.id ? link.id : null;
        linkFormTitle.textContent = editingId ? 'Sửa link cố định' : 'Thêm link cố định';
        linkTitleInput.value = (link && link.title) || '';
        linkSourceInput.value = (link && link.source) || '';
        linkUrlInput.value = (link && link.url) || '';
        linkError.textContent = '';
        UI.openOverlay(linkOverlay, {
            initialFocus: '#linkTitle',
            returnFocus: (window.Nav && Nav.current) || document.getElementById('addCurated') || undefined
        });
    }

    function closeLinkForm() {
        editingId = null;
        UI.closeOverlay(linkOverlay);
    }

    function errorText(err, fallback) {
        if (err && err.code === 'permission-denied') return 'Bạn không có quyền thực hiện thao tác này. Vui lòng đăng nhập lại.';
        if (err && err.code === 'unavailable') return 'Mất kết nối Firebase. Vui lòng kiểm tra Internet và thử lại.';
        return (err && err.message) || fallback;
    }

    async function saveLink() {
        if (!Store.isLoggedIn()) {
            UI.toast('Vui lòng đăng nhập để lưu link.', 'info');
            return;
        }
        const title = linkTitleInput.value.trim();
        const source = linkSourceInput.value.trim();
        const url = linkUrlInput.value.trim();
        linkError.textContent = '';
        if (!title) {
            linkError.textContent = 'Vui lòng nhập tiêu đề.';
            if (window.Nav) Nav.focus(linkTitleInput, { scroll: false });
            return;
        }
        if (!source) {
            linkError.textContent = 'Vui lòng nhập tên nguồn.';
            if (window.Nav) Nav.focus(linkSourceInput, { scroll: false });
            return;
        }
        if (!url) {
            linkError.textContent = 'Vui lòng nhập URL.';
            if (window.Nav) Nav.focus(linkUrlInput, { scroll: false });
            return;
        }
        if (!/^https?:\/\//i.test(url)) {
            linkError.textContent = 'URL phải bắt đầu bằng http:// hoặc https://';
            if (window.Nav) Nav.focus(linkUrlInput, { scroll: false });
            return;
        }
        const db = Store.getFirestore();
        if (!db) {
            linkError.textContent = 'Chưa kết nối được Firebase. Vui lòng kiểm tra Internet.';
            return;
        }
        linkSave.disabled = true;
        try {
            if (editingId) {
                await db.collection('curatedLinks').doc(editingId).update({ title, url, source });
            } else {
                const fieldValue = Store.fieldValue();
                await db.collection('curatedLinks').add({
                    title,
                    url,
                    source,
                    addedAt: fieldValue ? fieldValue.serverTimestamp() : new Date().toISOString()
                });
            }
            const wasEdit = !!editingId;
            editingId = null;
            UI.closeOverlay(linkOverlay);
            UI.toast(wasEdit ? 'Đã cập nhật link cố định.' : 'Đã thêm link cố định.', 'success', 2000);
            loadLinks();
        } catch (err) {
            console.warn('Không lưu được link cố định:', err);
            linkError.textContent = errorText(err, 'Không lưu được link cố định.');
        } finally {
            linkSave.disabled = false;
        }
    }

    async function deleteLink(id) {
        if (!Store.isLoggedIn()) {
            UI.toast('Vui lòng đăng nhập để thực hiện.', 'info');
            UI.openAccount();
            return;
        }
        const link = links.find((l) => l.id === id);
        const ok = await UI.confirm({
            title: 'Xóa link cố định?',
            message: link && link.title ? `Link “${link.title}” sẽ bị xóa khỏi Firebase.` : 'Link này sẽ bị xóa khỏi Firebase.',
            confirmText: 'Xóa link',
            cancelText: 'Giữ lại',
            danger: true
        });
        if (!ok) return;
        const db = Store.getFirestore();
        if (!db) { UI.toast('Chưa kết nối được Firebase.', 'error'); return; }
        try {
            await db.collection('curatedLinks').doc(id).delete();
            UI.toast('Đã xóa link cố định.', 'success', 2000);
            loadLinks();
        } catch (err) {
            console.warn('Không xóa được link cố định:', err);
            UI.toast(errorText(err, 'Không xóa được link cố định.'), 'error');
        }
    }

    /* ------------------------------- Time note ----------------------------- */

    function openTimeForm(link) {
        if (!link) return;
        timeLink = link;
        timeTitle.textContent = 'Ghi chú giờ xem';
        timeSub.textContent = `${link.title || 'Link cố định'}${link.source ? ' • ' + link.source : ''}`;
        timeInput.value = Store.getCuratedTime(link.url || '') || '';
        timeError.textContent = '';
        UI.openOverlay(timeOverlay, {
            initialFocus: '#timeInput',
            returnFocus: (window.Nav && Nav.current) || undefined
        });
    }

    function closeTimeForm() {
        timeLink = null;
        UI.closeOverlay(timeOverlay);
    }

    async function saveTimeNote() {
        if (!timeLink) return;
        const value = timeInput.value.trim();
        const link = timeLink;
        timeError.textContent = '';
        timeSave.disabled = true;
        try {
            await Store.saveCuratedTime({ title: link.title || '', url: link.url || '', time: value });
            timeLink = null;
            UI.closeOverlay(timeOverlay);
            UI.toast(value ? 'Đã lưu giờ xem.' : 'Đã xóa ghi chú giờ xem.', 'success', 1800);
            const freshBtn = listEl.querySelector(`[data-action="time"][data-id="${String(link.id).replace(/"/g, '\\"')}"]`);
            if (window.Nav) {
                if (freshBtn) Nav.focus(freshBtn, { scroll: false });
                else restoreFocus();
            }
        } catch (err) {
            console.warn('Không lưu được giờ xem:', err);
            timeError.textContent = errorText(err, 'Không lưu được giờ xem.');
        } finally {
            timeSave.disabled = false;
        }
    }

    /* -------------------------------- Events ------------------------------- */

    actionsEl.addEventListener('click', (event) => {
        if (event.target.closest('#addCurated')) openLinkForm(null);
    });

    noticeEl.addEventListener('click', (event) => {
        if (event.target.closest('[data-notice-action="login"]')) UI.openAccount();
    });

    listEl.addEventListener('click', (event) => {
        const trigger = event.target.closest('[data-action]');
        if (!trigger) return;
        const action = trigger.getAttribute('data-action');
        const id = trigger.getAttribute('data-id');
        if (action === 'retry') loadLinks();
        else if (action === 'add') openLinkForm(null);
        else if (action === 'login') UI.openAccount();
        else if (action === 'edit') {
            const link = links.find((l) => l.id === id);
            if (link) openLinkForm(link);
        } else if (action === 'delete') deleteLink(id);
        else if (action === 'time') {
            const link = links.find((l) => l.id === id);
            if (link) openTimeForm(link);
        }
    });

    document.getElementById('linkClose').addEventListener('click', closeLinkForm);
    document.getElementById('linkCancel').addEventListener('click', closeLinkForm);
    linkSave.addEventListener('click', saveLink);

    document.getElementById('timeClose').addEventListener('click', closeTimeForm);
    document.getElementById('timeCancel').addEventListener('click', closeTimeForm);
    timeSave.addEventListener('click', saveTimeNote);

    document.addEventListener('store:change', (event) => {
        renderAuthUi();
        const detail = event.detail || {};
        const logged = Store.isLoggedIn();
        if (logged !== lastLogged) {
            lastLogged = logged;
            renderList();
        } else if (detail.reason === 'curatedTimes') {
            renderList();
        }
    });

    /* --------------------------------- Init -------------------------------- */

    lastLogged = Store.isLoggedIn();
    renderAuthUi();
    renderList();
    loadLinks();
    restoreFocus();
})();
