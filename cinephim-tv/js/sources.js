/* CinePhim TV - Nguồn phim: đọc công khai từ Firestore, thêm/sửa/xóa khi đã đăng nhập */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;

    const SOURCE_COLORS = [
        { value: 'bg-blue-600', label: 'Xanh dương' },
        { value: 'bg-orange-600', label: 'Cam' },
        { value: 'bg-purple-600', label: 'Tím' },
        { value: 'bg-green-600', label: 'Xanh lá' },
        { value: 'bg-red-600', label: 'Đỏ' },
        { value: 'bg-teal-600', label: 'Teal' },
        { value: 'bg-pink-600', label: 'Hồng' },
        { value: 'bg-indigo-600', label: 'Indigo' }
    ];
    const SOURCE_COLOR_HEX = {
        'bg-blue-600': '#2563eb',
        'bg-orange-600': '#ea580c',
        'bg-purple-600': '#9333ea',
        'bg-green-600': '#16a34a',
        'bg-red-600': '#dc2626',
        'bg-teal-600': '#0d9488',
        'bg-pink-600': '#db2777',
        'bg-indigo-600': '#4f46e5'
    };
    const STATUS_COLORS = [
        { value: 'text-green-400', label: 'Xanh lá' },
        { value: 'text-purple-400', label: 'Tím' },
        { value: 'text-blue-400', label: 'Xanh dương' },
        { value: 'text-orange-400', label: 'Cam' },
        { value: 'text-red-400', label: 'Đỏ' },
        { value: 'text-teal-400', label: 'Teal' },
        { value: 'text-yellow-400', label: 'Vàng' },
        { value: 'text-gray-400', label: 'Xám' }
    ];
    const STATUS_COLOR_HEX = {
        'text-green-400': '#4ade80',
        'text-purple-400': '#c084fc',
        'text-blue-400': '#60a5fa',
        'text-orange-400': '#fb923c',
        'text-red-400': '#f87171',
        'text-teal-400': '#2dd4bf',
        'text-yellow-400': '#facc15',
        'text-gray-400': '#9ca3af'
    };

    const listEl = document.getElementById('sourceList');
    const actionsEl = document.getElementById('sourceActions');
    const noticeEl = document.getElementById('sourceNotice');

    const overlay = document.getElementById('sourceOverlay');
    const formTitle = document.getElementById('sourceFormTitle');
    const nameInput = document.getElementById('srcName');
    const taglineInput = document.getElementById('srcTagline');
    const descInput = document.getElementById('srcDesc');
    const statusInput = document.getElementById('srcStatus');
    const orderInput = document.getElementById('srcOrder');
    const urlInput = document.getElementById('srcUrl');
    const colorsEl = document.getElementById('srcColors');
    const statusColorsEl = document.getElementById('srcStatusColors');
    const errorEl = document.getElementById('srcError');
    const saveBtn = document.getElementById('srcSave');

    let sources = [];
    let editingId = null;
    let loadSeq = 0;
    let lastLogged = null;
    const formState = { color: 'bg-blue-600', statusColor: 'text-green-400' };

    window.TVPage = {};

    function safeUrl(raw) {
        const value = String(raw || '').trim();
        return /^https?:\/\//i.test(value) ? value : '';
    }

    function restoreFocus() {
        if (!window.Nav) return;
        if (Nav.current && Nav.current.isConnected && Nav.isVisible(Nav.current)) return;
        const candidates = [
            document.getElementById('addSource'),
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

    let authUiLogged = null;
    function renderAuthUi() {
        const logged = Store.isLoggedIn();
        if (logged === authUiLogged) return;
        authUiLogged = logged;
        if (logged) {
            actionsEl.innerHTML = `<button type="button" class="btn btn-primary" id="addSource">${UI.icon('plus')}<span>Thêm nguồn</span></button>`;
            noticeEl.innerHTML = '';
        } else {
            actionsEl.innerHTML = '';
            noticeEl.innerHTML = `
                <div class="notice" style="margin: 0.85rem var(--page-pad) 0; align-items: center">
                    ${UI.icon('info')}
                    <span style="flex: 1 1 auto">Bạn đang xem ở chế độ khách. Đăng nhập để thêm, sửa hoặc xóa nguồn phim.</span>
                    <button type="button" class="btn btn-primary btn-sm" data-notice-action="login">${UI.icon('login')}<span>Đăng nhập</span></button>
                </div>`;
        }
    }

    function sourceCard(source) {
        const id = source.id || '';
        const url = safeUrl(source.url);
        const color = SOURCE_COLOR_HEX[source.color] || '#ffd875';
        const statusColor = STATUS_COLOR_HEX[source.statusColor] || '#4ade80';
        const canEdit = Store.isLoggedIn();
        return `
            <div class="info-card" style="--card-color: ${color}">
                <div class="info-head">
                    <div style="min-width: 0">
                        <div class="info-title">${esc(source.name || 'Không tên')}</div>
                        ${source.tagline ? `<div class="info-tagline">${esc(source.tagline)}</div>` : ''}
                    </div>
                    ${source.status ? `<span class="info-status" style="color: ${statusColor}">${esc(source.status)}</span>` : ''}
                </div>
                ${source.description ? `<div class="info-desc">${esc(source.description)}</div>` : ''}
                ${url ? `<div class="info-url">${esc(url)}</div>` : ''}
                <div class="info-actions">
                    ${url ? `<a class="btn btn-primary btn-sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${UI.icon('external')}<span>Truy cập</span></a>` : ''}
                    ${canEdit ? `
                        <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${esc(id)}">${UI.icon('edit')}<span>Sửa</span></button>
                        <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${esc(id)}">${UI.icon('trash')}<span>Xóa</span></button>` : ''}
                </div>
            </div>`;
    }

    function renderList() {
        const hadFocusInList = !!(window.Nav && Nav.current && listEl.contains(Nav.current));
        if (!sources.length) {
            const logged = Store.isLoggedIn();
            listEl.innerHTML = `<div style="grid-column: 1 / -1">${Card.emptyState({
                icon: 'server',
                title: 'Chưa có nguồn phim nào',
                message: logged ? 'Nhấn “Thêm nguồn” để tạo nguồn phim đầu tiên.' : 'Đăng nhập để thêm nguồn phim đầu tiên cho mọi người cùng sử dụng.',
                actionLabel: logged ? 'Thêm nguồn' : 'Đăng nhập',
                actionAttr: `data-action="${logged ? 'add' : 'login'}"`
            })}</div>`;
        } else {
            listEl.innerHTML = sources.map(sourceCard).join('');
        }
        if (hadFocusInList || (window.Nav && (!Nav.current || !Nav.current.isConnected))) restoreFocus();
    }

    function renderLoadError(message) {
        listEl.innerHTML = `<div style="grid-column: 1 / -1">${Card.errorState(message || 'Không tải được danh sách nguồn phim.', 'data-action="retry"')}</div>`;
        restoreFocus();
    }

    /* ------------------------------ Load sources --------------------------- */

    async function loadSources() {
        const db = Store.getFirestore();
        if (!db) {
            renderLoadError('Chưa kết nối được Firebase. Vui lòng kiểm tra Internet rồi thử lại.');
            return;
        }
        const seq = ++loadSeq;
        if (!sources.length) {
            listEl.innerHTML = '<div style="grid-column: 1 / -1" class="empty-state"><p>Đang tải danh sách nguồn phim…</p></div>';
        }
        try {
            const snap = await db.collection('sources').get();
            if (seq !== loadSeq) return;
            sources = [];
            snap.forEach((doc) => sources.push(Object.assign({ id: doc.id }, doc.data())));
            sources.sort((a, b) => {
                const ao = Number(a.order) || 0;
                const bo = Number(b.order) || 0;
                if (ao !== bo) return ao - bo;
                return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
            });
            renderList();
        } catch (err) {
            if (seq !== loadSeq) return;
            console.warn('Không tải được nguồn phim:', err);
            renderLoadError(err.message || 'Không tải được danh sách nguồn phim.');
        }
    }

    /* -------------------------------- Form --------------------------------- */

    function renderFormChips() {
        colorsEl.innerHTML = SOURCE_COLORS.map((opt) =>
            `<button type="button" class="chip${formState.color === opt.value ? ' is-active' : ''}" data-color="${opt.value}" aria-pressed="${formState.color === opt.value}">
                <span style="width: 0.7rem; height: 0.7rem; border-radius: 50%; background: ${SOURCE_COLOR_HEX[opt.value]}; display: inline-block"></span>${esc(opt.label)}
            </button>`).join('');
        statusColorsEl.innerHTML = STATUS_COLORS.map((opt) =>
            `<button type="button" class="chip${formState.statusColor === opt.value ? ' is-active' : ''}" data-status-color="${opt.value}" aria-pressed="${formState.statusColor === opt.value}">
                <span style="width: 0.7rem; height: 0.7rem; border-radius: 50%; background: ${STATUS_COLOR_HEX[opt.value]}; display: inline-block"></span>${esc(opt.label)}
            </button>`).join('');
    }

    function openForm(source) {
        if (!Store.isLoggedIn()) {
            UI.toast('Vui lòng đăng nhập để thực hiện.', 'info');
            UI.openAccount();
            return;
        }
        editingId = source && source.id ? source.id : null;
        formTitle.textContent = editingId ? 'Sửa nguồn phim' : 'Thêm nguồn phim';
        nameInput.value = (source && source.name) || '';
        taglineInput.value = (source && source.tagline) || '';
        descInput.value = (source && source.description) || '';
        statusInput.value = (source && source.status) || '';
        orderInput.value = source && source.order !== undefined && source.order !== null ? String(source.order) : '';
        urlInput.value = (source && source.url) || '';
        formState.color = source && SOURCE_COLOR_HEX[source.color] ? source.color : 'bg-blue-600';
        formState.statusColor = source && STATUS_COLOR_HEX[source.statusColor] ? source.statusColor : 'text-green-400';
        errorEl.textContent = '';
        renderFormChips();
        UI.openOverlay(overlay, {
            initialFocus: '#srcName',
            returnFocus: (window.Nav && Nav.current) || document.getElementById('addSource') || undefined
        });
    }

    function closeForm() {
        editingId = null;
        UI.closeOverlay(overlay);
    }

    async function saveSource() {
        if (!Store.isLoggedIn()) {
            UI.toast('Vui lòng đăng nhập để lưu nguồn phim.', 'info');
            return;
        }
        const name = nameInput.value.trim();
        const url = urlInput.value.trim();
        errorEl.textContent = '';
        if (!name) {
            errorEl.textContent = 'Vui lòng nhập tên nguồn.';
            if (window.Nav) Nav.focus(nameInput, { scroll: false });
            return;
        }
        if (!url) {
            errorEl.textContent = 'Vui lòng nhập URL nguồn.';
            if (window.Nav) Nav.focus(urlInput, { scroll: false });
            return;
        }
        if (!/^https?:\/\//i.test(url)) {
            errorEl.textContent = 'URL phải bắt đầu bằng http:// hoặc https://';
            if (window.Nav) Nav.focus(urlInput, { scroll: false });
            return;
        }
        const parsedOrder = parseInt(orderInput.value.trim(), 10);
        const payload = {
            name,
            tagline: taglineInput.value.trim(),
            description: descInput.value.trim(),
            status: statusInput.value.trim(),
            statusColor: formState.statusColor,
            url,
            color: formState.color,
            order: Number.isFinite(parsedOrder) ? parsedOrder : 0
        };
        const db = Store.getFirestore();
        if (!db) {
            errorEl.textContent = 'Chưa kết nối được Firebase. Vui lòng kiểm tra Internet.';
            return;
        }
        saveBtn.disabled = true;
        try {
            if (editingId) await db.collection('sources').doc(editingId).update(payload);
            else await db.collection('sources').add(payload);
            const wasEdit = !!editingId;
            editingId = null;
            UI.closeOverlay(overlay);
            UI.toast(wasEdit ? 'Đã cập nhật nguồn phim.' : 'Đã thêm nguồn phim.', 'success', 2000);
            loadSources();
        } catch (err) {
            console.warn('Không lưu được nguồn phim:', err);
            errorEl.textContent = errorText(err, 'Không lưu được nguồn phim.');
        } finally {
            saveBtn.disabled = false;
        }
    }

    async function deleteSource(id) {
        if (!Store.isLoggedIn()) {
            UI.toast('Vui lòng đăng nhập để thực hiện.', 'info');
            UI.openAccount();
            return;
        }
        const source = sources.find((s) => s.id === id);
        const ok = await UI.confirm({
            title: 'Xóa nguồn phim?',
            message: source && source.name ? `Nguồn “${source.name}” sẽ bị xóa khỏi Firebase.` : 'Nguồn phim này sẽ bị xóa khỏi Firebase.',
            confirmText: 'Xóa nguồn',
            cancelText: 'Giữ lại',
            danger: true
        });
        if (!ok) return;
        const db = Store.getFirestore();
        if (!db) { UI.toast('Chưa kết nối được Firebase.', 'error'); return; }
        try {
            await db.collection('sources').doc(id).delete();
            UI.toast('Đã xóa nguồn phim.', 'success', 2000);
            loadSources();
        } catch (err) {
            console.warn('Không xóa được nguồn phim:', err);
            UI.toast(errorText(err, 'Không xóa được nguồn phim.'), 'error');
        }
    }

    function errorText(err, fallback) {
        if (err && err.code === 'permission-denied') return 'Bạn không có quyền thực hiện thao tác này. Vui lòng đăng nhập lại.';
        if (err && err.code === 'unavailable') return 'Mất kết nối Firebase. Vui lòng kiểm tra Internet và thử lại.';
        return (err && err.message) || fallback;
    }

    /* -------------------------------- Events ------------------------------- */

    actionsEl.addEventListener('click', (event) => {
        if (event.target.closest('#addSource')) openForm(null);
    });

    noticeEl.addEventListener('click', (event) => {
        if (event.target.closest('[data-notice-action="login"]')) UI.openAccount();
    });

    listEl.addEventListener('click', (event) => {
        const trigger = event.target.closest('[data-action]');
        if (!trigger) return;
        const action = trigger.getAttribute('data-action');
        const id = trigger.getAttribute('data-id');
        if (action === 'retry') loadSources();
        else if (action === 'add') openForm(null);
        else if (action === 'login') UI.openAccount();
        else if (action === 'edit') {
            const source = sources.find((s) => s.id === id);
            if (source) openForm(source);
        } else if (action === 'delete') deleteSource(id);
    });

    colorsEl.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-color]');
        if (!chip) return;
        formState.color = chip.getAttribute('data-color');
        colorsEl.querySelectorAll('[data-color]').forEach((c) => {
            const active = c === chip;
            c.classList.toggle('is-active', active);
            c.setAttribute('aria-pressed', String(active));
        });
    });

    statusColorsEl.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-status-color]');
        if (!chip) return;
        formState.statusColor = chip.getAttribute('data-status-color');
        statusColorsEl.querySelectorAll('[data-status-color]').forEach((c) => {
            const active = c === chip;
            c.classList.toggle('is-active', active);
            c.setAttribute('aria-pressed', String(active));
        });
    });

    document.getElementById('srcClose').addEventListener('click', closeForm);
    document.getElementById('srcCancel').addEventListener('click', closeForm);
    saveBtn.addEventListener('click', saveSource);

    document.addEventListener('store:change', () => {
        renderAuthUi();
        const logged = Store.isLoggedIn();
        if (logged !== lastLogged) {
            lastLogged = logged;
            renderList();
        }
    });

    /* --------------------------------- Init -------------------------------- */

    lastLogged = Store.isLoggedIn();
    renderAuthUi();
    renderList();
    loadSources();
    restoreFocus();
})();
