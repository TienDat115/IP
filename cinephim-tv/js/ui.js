/* CinePhim TV - Shared shell, header, overlays, toast and account UI */
(function () {
    'use strict';

    const ICONS = {
        play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
        home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
        compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4.5 4.5"/>',
        library: '<path d="M6 4h12v16l-6-3.5L6 20z"/>',
        server: '<rect x="4" y="5" width="16" height="6" rx="2"/><rect x="4" y="13" width="16" height="6" rx="2"/><path d="M8 8h.01M8 16h.01"/>',
        swap: '<path d="M4 7h13M13 3l4 4-4 4M20 17H7M11 13l-4 4 4 4"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"/>',
        heart: '<path d="M12 20.5 4.3 13a5.2 5.2 0 0 1 7.4-7.3l.3.3.3-.3a5.2 5.2 0 0 1 7.4 7.3z"/>',
        pin: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        note: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 15h7"/>',
        trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
        edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        close: '<path d="M6 6l12 12M18 6 6 18"/>',
        check: '<path d="m5 12 4.5 4.5L19 7"/>',
        mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v4"/>',
        keyboard: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h.01M11 9h.01M15 9h.01M18 9h.01M7 13h.01M11 13h.01M15 13h.01M18 13h.01M8 16h8"/>',
        backspace: '<path d="M9 6h11v12H9l-5-6z"/><path d="m12 9 5 6M17 9l-5 6"/>',
        arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
        external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6H5V6h6"/>',
        refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
        warning: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17h.01"/>',
        chevronRight: '<path d="m9 5 7 7-7 7"/>',
        chevronLeft: '<path d="m15 5-7 7 7 7"/>',
        chevronDown: '<path d="m5 9 7 7 7-7"/>',
        film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
        logout: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M18 12H9"/>',
        login: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h9"/>',
        x: '<path d="M6 6l12 12M18 6 6 18"/>'
    };

    function icon(name, extraClass = '') {
        const body = ICONS[name] || ICONS.info;
        return `<svg class="icon ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
    }

    const esc = (value) => window.escapeHtml(value);

    const NAV_ITEMS = [
        { id: 'home', href: 'index.html', label: 'Trang chủ', icon: 'home' },
        { id: 'browse', href: 'browse.html', label: 'Khám phá', icon: 'compass' },
        { id: 'search', href: 'search.html', label: 'Tìm kiếm', icon: 'search' },
        { id: 'library', href: 'library.html', label: 'Thư viện', icon: 'library' },
        { id: 'sources', href: 'sources.html', label: 'Nguồn phim', icon: 'server' },
        { id: 'curated', href: 'curated-links.html', label: 'Link cố định', icon: 'link' }
    ];

    const UI = {
        icon,
        overlays: [],
        overlayStack: [],
        _initialized: false,
        authTab: 'login',
        _confirmResolve: null
    };

    function currentPageId() {
        return document.body.getAttribute('data-page') || 'home';
    }

    function buildHeader() {
        const pageId = currentPageId();
        const navHtml = NAV_ITEMS.map((item) => {
            const active = item.id === pageId;
            return `<a href="${item.href}" class="nav-link${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}>${icon(item.icon)}<span>${esc(item.label)}</span></a>`;
        }).join('');
        return `
            <div class="header-inner">
                <a href="index.html" class="brand" aria-label="CinePhim TV - Trang chủ">
                    <span class="brand-mark">${icon('play')}</span>
                    <span class="brand-text"><span class="brand-name">CinePhim</span><span class="brand-tv">TV</span></span>
                </a>
                <nav class="main-nav" aria-label="Điều hướng chính">${navHtml}</nav>
                <button type="button" id="sourceButton" class="source-btn" aria-label="Đổi nguồn phim" aria-haspopup="dialog">
                    <span class="source-btn-icon">${icon('swap')}</span>
                    <span class="source-label" id="sourceLabel">NguonC</span>
                    ${icon('chevronDown')}
                </button>
                <button type="button" id="accountButton" class="account-btn" aria-label="Đăng nhập" aria-haspopup="dialog">
                    <span class="account-avatar" id="accountAvatar">${icon('user')}</span>
                </button>
            </div>`;
    }

    function buildOverlays() {
        const account = document.createElement('div');
        account.id = 'accountOverlay';
        account.className = 'overlay hidden';
        account.setAttribute('aria-hidden', 'true');
        account.innerHTML = `
            <div class="modal-card account-card" role="dialog" aria-modal="true" aria-labelledby="accountTitle">
                <button type="button" class="modal-close" data-account-close aria-label="Đóng">${icon('close')}</button>
                <div id="accountContent"></div>
            </div>`;

        const confirm = document.createElement('div');
        confirm.id = 'confirmOverlay';
        confirm.className = 'overlay hidden';
        confirm.setAttribute('aria-hidden', 'true');
        confirm.innerHTML = `
            <div class="modal-card confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="confirmTitle" aria-describedby="confirmMessage">
                <div class="confirm-icon" id="confirmIcon"></div>
                <h2 id="confirmTitle"></h2>
                <p id="confirmMessage"></p>
                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" id="confirmCancel">Hủy</button>
                    <button type="button" class="btn btn-secondary" id="confirmExtra" hidden></button>
                    <button type="button" class="btn btn-primary" id="confirmOk">Đồng ý</button>
                </div>
            </div>`;

        const source = document.createElement('div');
        source.id = 'sourceOverlay';
        source.className = 'overlay hidden';
        source.setAttribute('aria-hidden', 'true');
        source.innerHTML = `
            <div class="modal-card source-card" role="dialog" aria-modal="true" aria-labelledby="sourceTitle">
                <button type="button" class="modal-close" data-source-close aria-label="Đóng">${icon('close')}</button>
                <p class="eyebrow">Nguồn dữ liệu phim</p>
                <h2 id="sourceTitle">Chọn nguồn phim</h2>
                <p class="account-sub">Đang dùng nguồn <span class="source-current-name" id="sourceCurrentName">NguonC</span>. Đổi nguồn sẽ tải lại trang chủ.</p>
                <div class="source-list" id="sourceList" role="radiogroup" aria-label="Danh sách nguồn phim"></div>
            </div>`;

        document.body.appendChild(account);
        document.body.appendChild(confirm);
        document.body.appendChild(source);

        const toastRoot = document.createElement('div');
        toastRoot.id = 'toastRoot';
        toastRoot.className = 'toast-root';
        toastRoot.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastRoot);

        UI.overlays.push(account, confirm, source);
    }

    /* ------------------------------ Toast ----------------------------------- */

    UI.toast = function (message, type = 'success', duration = 2800) {
        const root = document.getElementById('toastRoot');
        if (!root) return;
        while (root.children.length >= 3) root.removeChild(root.firstElementChild);
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        const ico = type === 'error' || type === 'warning' ? 'warning' : (type === 'info' ? 'info' : 'check');
        el.innerHTML = `<span class="toast-icon">${icon(ico)}</span><span class="toast-msg">${esc(message)}</span>`;
        root.appendChild(el);
        setTimeout(() => {
            el.classList.add('is-leaving');
            setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
        }, Math.max(1200, duration));
    };

    /* ----------------------------- Overlays --------------------------------- */

    UI.topOverlay = function () {
        const stack = UI.overlayStack;
        for (let i = stack.length - 1; i >= 0; i--) {
            const el = stack[i];
            if (el && !el.classList.contains('hidden')) return el;
        }
        return null;
    };

    UI.openOverlay = function (elOrId, options = {}) {
        const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
        if (!el) return null;
        if (el.classList.contains('hidden')) {
            el._returnFocus = options.returnFocus || (window.Nav && Nav.current) || document.activeElement;
            el.classList.remove('hidden');
            el.setAttribute('aria-hidden', 'false');
        }
        el._onClose = options.onClose || null;
        el._initialFocus = options.initialFocus || null;
        if (!UI.overlayStack.includes(el)) UI.overlayStack.push(el);
        document.body.classList.add('has-overlay');
        if (options.focus !== false && window.Nav) {
            const preferred = options.initialFocus || null;
            const ok = Nav.focusInitial(el, preferred);
            if (!ok) setTimeout(() => { if (!el.classList.contains('hidden')) Nav.focusInitial(el, preferred); }, 30);
        }
        return el;
    };

    UI.closeOverlay = function (elOrId, options = {}) {
        const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
        if (!el) return false;
        const wasOpen = !el.classList.contains('hidden');
        el.classList.add('hidden');
        el.setAttribute('aria-hidden', 'true');
        UI.overlayStack = UI.overlayStack.filter((item) => item !== el);
        if (!UI.overlayStack.length) document.body.classList.remove('has-overlay');
        const onClose = el._onClose;
        el._onClose = null;
        el._initialFocus = null;
        const returnFocus = el._returnFocus;
        el._returnFocus = null;

        if (wasOpen && typeof onClose === 'function') {
            try { onClose({ viaBack: !!options.viaBack, result: options.result }); } catch (err) { console.error('Overlay onClose error:', err); }
        }

        const top = UI.topOverlay();
        if (top && window.Nav) {
            if (!top.contains(document.activeElement)) {
                if (!(Nav.current && top.contains(Nav.current) && Nav.isVisible(Nav.current))) {
                    Nav.focusInitial(top, top._initialFocus);
                }
            }
        } else if (window.Nav) {
            if (returnFocus && returnFocus.isConnected && Nav.isVisible(returnFocus)) {
                Nav.focus(returnFocus, { scroll: false });
            } else {
                Nav.ensureFocus();
            }
        }
        return wasOpen;
    };

    UI.closeAllOverlays = function () {
        const stack = UI.overlayStack.slice();
        for (let i = stack.length - 1; i >= 0; i--) UI.closeOverlay(stack[i]);
    };

    UI.handleBack = function () {
        const top = UI.topOverlay();
        if (!top) return false;
        UI.closeOverlay(top, { viaBack: true });
        return true;
    };

    /* ------------------------------ Confirm --------------------------------- */

    UI.confirm = function (options = {}) {
        const overlay = document.getElementById('confirmOverlay');
        if (!overlay) return Promise.resolve(false);
        // Nếu đang có confirm chưa xử lý thì đóng lại (coi như hủy).
        if (UI._confirmResolve) {
            const prev = UI._confirmResolve;
            UI._confirmResolve = null;
            prev(false);
            UI.closeOverlay(overlay, { silent: true });
        }
        const title = options.title || 'Xác nhận';
        const message = options.message || '';
        const confirmText = options.confirmText || 'Đồng ý';
        const cancelText = options.cancelText || 'Hủy';
        const danger = !!options.danger;

        overlay.querySelector('#confirmTitle').textContent = title;
        overlay.querySelector('#confirmMessage').textContent = message;
        const cancelBtn = overlay.querySelector('#confirmCancel');
        const okBtn = overlay.querySelector('#confirmOk');
        const extraBtn = overlay.querySelector('#confirmExtra');
        const iconBox = overlay.querySelector('#confirmIcon');
        cancelBtn.textContent = cancelText;
        okBtn.textContent = confirmText;
        okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
        iconBox.className = `confirm-icon ${danger ? 'is-danger' : 'is-info'}`;
        iconBox.innerHTML = icon(danger ? 'warning' : 'info');
        cancelBtn.style.display = options.hideCancel ? 'none' : '';
        if (extraBtn) {
            extraBtn.hidden = !options.extraText;
            if (options.extraText) extraBtn.textContent = options.extraText;
        }

        return new Promise((resolve) => {
            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                UI._confirmResolve = null;
                if (overlay.classList.contains('hidden')) resolve(result);
                else UI.closeOverlay(overlay, { result });
                resolve(result);
            };
            UI._confirmResolve = finish;
            overlay._onClose = () => { if (!settled) { settled = true; UI._confirmResolve = null; resolve(false); } };
            UI.openOverlay(overlay, {
                initialFocus: options.focusConfirm ? '#confirmOk' : '#confirmCancel',
                returnFocus: options.returnFocus
            });
            cancelBtn.onclick = () => finish(false);
            okBtn.onclick = () => finish(true);
            if (extraBtn) extraBtn.onclick = () => finish('extra');
        });
    };

    UI.alert = function (options = {}) {
        return UI.confirm({
            title: options.title || 'Thông báo',
            message: options.message || '',
            confirmText: options.confirmText || 'Đã hiểu',
            hideCancel: true,
            focusConfirm: true,
            danger: false
        });
    };

    // Chặn mở phim thuộc nguồn khác (đã xem/ghim ở nguồn đó): hỏi chuyển nguồn, mở ở nguồn hiện tại, hoặc huỷ.
    // Trả true nếu đã chặn điều hướng mặc định (kể cả khi người dùng huỷ).
    UI.interceptSourceMismatch = async function (event) {
        const anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
        if (!anchor) return false;
        let url;
        try { url = new URL(anchor.href); } catch (err) { return false; }
        if (!/(^|\/)movie\.html$/.test(url.pathname)) return false;
        const slug = url.searchParams.get('slug');
        if (!slug || !window.Store || typeof Store.getPreferredSource !== 'function' || !window.API) return false;

        // Kiểm tra đồng bộ trước để preventDefault kịp trước hành động mặc định của trình duyệt.
        const quickSrc = Store.getPreferredSource(slug);
        if (!quickSrc || quickSrc === API.currentSourceKey) return false;
        event.preventDefault();

        if (API.whenReady) { try { await API.whenReady(); } catch (err) { /* dùng cấu hình hiện có */ } }
        const src = Store.getPreferredSource(slug);
        if (!src || src === API.currentSourceKey || !API.isSourceEnabled(src)) {
            window.location.href = anchor.href;
            return true;
        }

        const targetName = (API.SOURCES[src] && API.SOURCES[src].name) || src;
        const currentName = (API.currentSource && API.currentSource.name) || API.currentSourceKey;
        const choice = await UI.confirm({
            title: 'Chuyển nguồn phim?',
            message: `Bạn đã xem phim này ở nguồn ${targetName}, hiện đang dùng nguồn ${currentName}.`,
            confirmText: `Chuyển sang ${targetName}`,
            cancelText: 'Huỷ',
            extraText: 'Mở ở nguồn hiện tại'
        });
        if (choice === true) {
            if (API.rememberSource(src)) window.location.href = anchor.href;
        } else if (choice === 'extra') {
            window.location.href = anchor.href;
        }
        return true;
    };

    UI.confirmExit = async function () {
        const ok = await UI.confirm({
            title: 'Thoát ứng dụng?',
            message: 'Bạn có muốn thoát CinePhim TV không?',
            confirmText: 'Thoát ứng dụng',
            cancelText: 'Ở lại',
            danger: true,
            focusConfirm: false
        });
        if (!ok) return;
        const appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
        if (appPlugin && typeof appPlugin.exitApp === 'function') {
            try { appPlugin.exitApp(); return; } catch (err) { console.warn(err); }
        }
        UI.toast('Trên trình duyệt, hãy đóng thẻ để thoát ứng dụng.', 'info');
    };

    /* ------------------------------ Account --------------------------------- */

    function updateAccountButton() {
        const btn = document.getElementById('accountButton');
        if (!btn) return;
        const user = window.Store ? Store.state.user : null;
        const avatar = document.getElementById('accountAvatar');
        if (user) {
            const email = user.email || 'Tài khoản';
            const first = email.charAt(0).toUpperCase() || 'U';
            btn.classList.add('is-user');
            if (avatar) avatar.textContent = first;
            btn.setAttribute('aria-label', 'Tài khoản: ' + email);
            btn.setAttribute('title', email);
        } else {
            btn.classList.remove('is-user');
            if (avatar) avatar.innerHTML = icon('user');
            btn.setAttribute('aria-label', 'Đăng nhập');
            btn.setAttribute('title', 'Đăng nhập');
        }
    }

    function authField(id, label, type, placeholder, maxLength, autofocus) {
        return `
            <label class="field">
                <span class="field-label">${esc(label)}</span>
                <input id="${id}" class="tv-input" type="${type}" readonly data-vk="1" inputmode="none"
                    autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="${maxLength}"
                    placeholder="${esc(placeholder)}"${autofocus ? ' data-autofocus' : ''}>
            </label>`;
    }

    function renderAccountContent() {
        const box = document.getElementById('accountContent');
        if (!box) return;
        const user = window.Store ? Store.state.user : null;
        if (user) {
            const st = Store.state;
            box.innerHTML = `
                <div class="account-head">
                    <div class="account-big-avatar">${esc((user.email || 'U').charAt(0).toUpperCase())}</div>
                    <div class="account-head-text">
                        <p class="eyebrow">Tài khoản CinePhim</p>
                        <h2 id="accountTitle">${esc(user.email || 'Người dùng')}</h2>
                        <p class="account-sync">${st.syncing ? 'Đang đồng bộ dữ liệu từ Firebase…' : 'Đã kết nối Firebase • đồng bộ với web & mobile'}</p>
                    </div>
                </div>
                <div class="account-stats">
                    <div class="stat"><span class="stat-num">${st.favorites.length}</span><span class="stat-label">Yêu thích</span></div>
                    <div class="stat"><span class="stat-num">${st.watchHistory.length}</span><span class="stat-label">Đã xem</span></div>
                    <div class="stat"><span class="stat-num">${st.pinnedMovies.length}</span><span class="stat-label">Đã ghim</span></div>
                    <div class="stat"><span class="stat-num">${st.watchTimeNotes.length}</span><span class="stat-label">Ghi chú</span></div>
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn btn-primary" data-account-action="go-library" data-autofocus>${icon('library')}<span>Thư viện của tôi</span></button>
                    <button type="button" class="btn btn-danger" data-account-action="logout">${icon('logout')}<span>Đăng xuất</span></button>
                </div>`;
            return;
        }

        const tab = UI.authTab === 'register' ? 'register' : 'login';
        const isRegister = tab === 'register';
        box.innerHTML = `
            <p class="eyebrow">Tài khoản CinePhim</p>
            <h2 id="accountTitle">${isRegister ? 'Tạo tài khoản mới' : 'Đăng nhập'}</h2>
            <p class="account-sub">Đăng nhập để đồng bộ yêu thích, lịch sử xem, phim ghim và ghi chú với web/mobile CinePhim.</p>
            <div class="auth-tabs" role="tablist">
                <button type="button" class="auth-tab${!isRegister ? ' is-active' : ''}" data-account-tab="login" role="tab" aria-selected="${!isRegister}">Đăng nhập</button>
                <button type="button" class="auth-tab${isRegister ? ' is-active' : ''}" data-account-tab="register" role="tab" aria-selected="${isRegister}">Đăng ký</button>
            </div>
            ${!isRegister ? `
                <form class="auth-form" id="loginForm" novalidate>
                    ${authField('loginEmail', 'Email', 'email', 'email@example.com', 80, true)}
                    ${authField('loginPassword', 'Mật khẩu', 'password', 'Tối thiểu 6 ký tự', 60, false)}
                    <p class="form-error" id="authError" role="alert"></p>
                    <button type="button" class="btn btn-primary btn-block" id="loginSubmit">${icon('login')}<span>Đăng nhập</span></button>
                    <p class="form-hint">${icon('keyboard')}<span>Nhấn OK vào ô nhập để mở bàn phím ảo.</span></p>
                </form>` : `
                <form class="auth-form" id="registerForm" novalidate>
                    ${authField('registerEmail', 'Email', 'email', 'email@example.com', 80, true)}
                    ${authField('registerPassword', 'Mật khẩu', 'password', 'Ít nhất 6 ký tự', 60, false)}
                    ${authField('registerConfirm', 'Xác nhận mật khẩu', 'password', 'Nhập lại mật khẩu', 60, false)}
                    <p class="form-error" id="authError" role="alert"></p>
                    <button type="button" class="btn btn-primary btn-block" id="registerSubmit">${icon('user')}<span>Tạo tài khoản</span></button>
                    <p class="form-hint">${icon('keyboard')}<span>Nhấn OK vào ô nhập để mở bàn phím ảo.</span></p>
                </form>`}`;
    }

    function setAuthError(message) {
        const el = document.getElementById('authError');
        if (el) el.textContent = message || '';
    }

    async function submitLogin() {
        const email = document.getElementById('loginEmail')?.value.trim() || '';
        const password = document.getElementById('loginPassword')?.value || '';
        if (!email) { setAuthError('Vui lòng nhập email.'); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setAuthError('Email không hợp lệ.'); return; }
        if (!password) { setAuthError('Vui lòng nhập mật khẩu.'); return; }
        const btn = document.getElementById('loginSubmit');
        if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
        setAuthError('');
        try {
            await Store.login(email, password);
            const overlay = document.getElementById('accountOverlay');
            UI.closeOverlay(overlay);
            UI.toast('Đăng nhập thành công!', 'success');
        } catch (err) {
            console.warn('Login error:', err);
            setAuthError(err && err.code ? Store.mapAuthError(err) : (err.message || 'Đăng nhập thất bại.'));
            if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
            const pw = document.getElementById('loginPassword');
            if (pw) setTimeout(() => { if (window.Nav) Nav.focus(pw, { scroll: false }); }, 0);
        }
    }

    async function submitRegister() {
        const email = document.getElementById('registerEmail')?.value.trim() || '';
        const password = document.getElementById('registerPassword')?.value || '';
        const confirm = document.getElementById('registerConfirm')?.value || '';
        if (!email) { setAuthError('Vui lòng nhập email.'); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setAuthError('Email không hợp lệ.'); return; }
        if (password.length < 6) { setAuthError('Mật khẩu phải có ít nhất 6 ký tự.'); return; }
        if (password !== confirm) { setAuthError('Mật khẩu xác nhận không khớp.'); return; }
        const btn = document.getElementById('registerSubmit');
        if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
        setAuthError('');
        try {
            await Store.register(email, password);
            const overlay = document.getElementById('accountOverlay');
            UI.closeOverlay(overlay);
            UI.toast('Tạo tài khoản thành công!', 'success');
        } catch (err) {
            console.warn('Register error:', err);
            setAuthError(err && err.code ? Store.mapAuthError(err) : (err.message || 'Đăng ký thất bại.'));
            if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
            const pw = document.getElementById('registerPassword');
            if (pw) setTimeout(() => { if (window.Nav) Nav.focus(pw, { scroll: false }); }, 0);
        }
    }

    function bindAccountOverlay() {
        const overlay = document.getElementById('accountOverlay');
        if (!overlay) return;
        overlay.addEventListener('click', async (event) => {
            const closeBtn = event.target.closest('[data-account-close]');
            if (closeBtn) { UI.closeOverlay(overlay); return; }
            const tabBtn = event.target.closest('[data-account-tab]');
            if (tabBtn) {
                UI.authTab = tabBtn.getAttribute('data-account-tab') === 'register' ? 'register' : 'login';
                renderAccountContent();
                if (window.Nav) Nav.focusInitial(overlay);
                return;
            }
            const actionBtn = event.target.closest('[data-account-action]');
            if (actionBtn) {
                const action = actionBtn.getAttribute('data-account-action');
                if (action === 'go-library') {
                    UI.closeOverlay(overlay);
                    window.location.href = 'library.html';
                    return;
                }
                if (action === 'logout') {
                    actionBtn.disabled = true;
                    try {
                        await Store.logout();
                        UI.authTab = 'login';
                        UI.closeOverlay(overlay);
                        UI.toast('Đã đăng xuất.', 'success');
                    } catch (err) {
                        console.warn('Logout error:', err);
                        actionBtn.disabled = false;
                        UI.toast('Không thể đăng xuất. Vui lòng thử lại.', 'error');
                    }
                }
                return;
            }
            const submitBtn = event.target.closest('#loginSubmit, #registerSubmit');
            if (submitBtn) {
                if (submitBtn.id === 'loginSubmit') submitLogin();
                else submitRegister();
            }
        });
        overlay.addEventListener('keydown', (event) => {
            // Form không dùng submit native (nút là type=button), tránh reload nếu trình duyệt kích hoạt submit.
            if (event.key === 'Enter' && event.target && event.target.tagName === 'INPUT') event.preventDefault();
        });
    }

    UI.openAccount = function () {
        const overlay = document.getElementById('accountOverlay');
        if (!overlay) return;
        if (!Store.state.user) UI.authTab = 'login';
        renderAccountContent();
        UI.openOverlay(overlay, { initialFocus: overlay.querySelector('[data-autofocus]') || undefined });
    };

    function bindAccountButton() {
        const btn = document.getElementById('accountButton');
        if (!btn) return;
        btn.addEventListener('click', UI.openAccount);
    }

    /* --------------------------- Source picker ------------------------------- */

    function enabledSourceKeys() {
        if (!window.API || !API.SOURCES) return [];
        return Object.keys(API.SOURCES).filter((key) => API.isSourceEnabled(key));
    }

    function currentSourceName() {
        if (window.API && API.currentSource && API.currentSource.name) return API.currentSource.name;
        return (window.API && API.currentSourceKey) || 'NguonC';
    }

    function updateSourceButton() {
        const btn = document.getElementById('sourceButton');
        const label = document.getElementById('sourceLabel');
        if (!btn) return;
        if (enabledSourceKeys().length < 2) {
            btn.hidden = true;
            return;
        }
        btn.hidden = false;
        const name = currentSourceName();
        if (label) label.textContent = name;
        btn.setAttribute('aria-label', `Đổi nguồn phim, đang dùng ${name}`);
    }

    function renderSourceList() {
        const list = document.getElementById('sourceList');
        const currentNameEl = document.getElementById('sourceCurrentName');
        if (!list) return;
        if (currentNameEl) currentNameEl.textContent = currentSourceName();
        list.innerHTML = enabledSourceKeys().map((key) => {
            const source = API.SOURCES[key];
            const isCurrent = key === API.currentSourceKey;
            return `
                <button type="button" class="source-item${isCurrent ? ' is-active' : ''}" role="radio" aria-checked="${isCurrent}" data-source-key="${esc(key)}"${isCurrent ? ' data-autofocus' : ''}>
                    <span class="source-item-icon">${icon('server')}</span>
                    <span>${esc(source.name || key)}</span>
                    ${isCurrent ? `<span class="source-check">${icon('check')}</span>` : ''}
                </button>`;
        }).join('');
    }

    UI.openSourcePicker = function () {
        const overlay = document.getElementById('sourceOverlay');
        if (!overlay) return;
        renderSourceList();
        UI.openOverlay(overlay, {
            initialFocus: overlay.querySelector('.source-item.is-active, .source-item') || undefined,
            returnFocus: document.getElementById('sourceButton') || undefined
        });
    };

    function bindSourceButton() {
        const btn = document.getElementById('sourceButton');
        if (!btn) return;
        btn.addEventListener('click', UI.openSourcePicker);
    }

    function bindSourceOverlay() {
        const overlay = document.getElementById('sourceOverlay');
        if (!overlay) return;
        overlay.addEventListener('click', (event) => {
            if (event.target.closest('[data-source-close]')) {
                UI.closeOverlay(overlay);
                return;
            }
            const item = event.target.closest('[data-source-key]');
            if (!item) return;
            const key = item.getAttribute('data-source-key');
            if (!key || key === (window.API && API.currentSourceKey)) {
                UI.closeOverlay(overlay);
                return;
            }
            if (window.API && API.setSource(key)) updateSourceButton();
        });
    }

    /* ----------------------------- Shell init ------------------------------- */

    // Màn hình chờ: hiện sẵn trong HTML, chỉ tắt khi Store đồng bộ Firebase xong.
    function hideSplash() {
        const splash = document.getElementById('appSplash');
        if (!splash || splash.classList.contains('is-hidden')) return;
        splash.classList.add('is-hidden');
        setTimeout(() => {
            if (splash.parentNode) splash.parentNode.removeChild(splash);
            if (window.Nav && (!Nav.current || !Nav.current.isConnected)) Nav.ensureFocus();
        }, 400);
    }

    function bindSplash() {
        const splash = document.getElementById('appSplash');
        if (!splash) return;
        const statusEl = document.getElementById('appSplashStatus');
        document.addEventListener('store:change', () => {
            if (!statusEl || !window.Store) return;
            if (Store.state.syncing) statusEl.textContent = 'Đang đồng bộ dữ liệu từ Firebase…';
        });
        if (window.Store && Store.ready) Store.ready.then(hideSplash, hideSplash);
        else hideSplash();
    }

    UI.initShell = function () {
        if (UI._initialized) return;
        UI._initialized = true;

        bindSplash();

        const header = document.getElementById('appHeader');
        if (header) {
            header.className = 'site-header';
            header.innerHTML = buildHeader();
        }
        buildOverlays();
        bindAccountButton();
        bindAccountOverlay();
        bindSourceButton();
        bindSourceOverlay();
        updateSourceButton();
        if (window.API && API.ready) API.ready.then(updateSourceButton).catch(() => {});

        const confirmOverlay = document.getElementById('confirmOverlay');
        if (confirmOverlay) {
            confirmOverlay.addEventListener('click', (event) => {
                if (event.target === confirmOverlay) {
                    const cancel = confirmOverlay.querySelector('#confirmCancel');
                    if (cancel && cancel.style.display !== 'none') cancel.click();
                }
            });
        }

        // Ô nhập TV: click / OK để mở bàn phím ảo.
        document.addEventListener('click', (event) => {
            const input = event.target.closest && event.target.closest('input[data-vk], textarea[data-vk]');
            if (!input) return;
            if (event.target.closest('.overlay') && event.target.closest('.overlay').classList.contains('hidden')) return;
            event.preventDefault();
            if (window.VirtualKeyboard && typeof VirtualKeyboard.openForInput === 'function') {
                VirtualKeyboard.openForInput(input);
            }
        });

        // Cập nhật header khi đăng nhập / đăng xuất.
        const onStoreChange = (detail) => {
            updateAccountButton();
            const overlay = document.getElementById('accountOverlay');
            const visible = overlay && !overlay.classList.contains('hidden');
            if (visible && (detail.type === 'auth' || detail.type === 'data')) {
                const activeId = document.activeElement && document.activeElement.id;
                // Không re-render khi người dùng đang gõ form đăng nhập.
                if (!activeId || !/^(login|register)/.test(activeId)) {
                    renderAccountContent();
                }
            }
        };
        document.addEventListener('store:change', (event) => onStoreChange(event.detail || {}));
        document.addEventListener('store:error', (event) => {
            const msg = event.detail && event.detail.message;
            if (msg) UI.toast(msg, 'error', 3600);
        });

        updateAccountButton();
        bindHeaderScroll();
        if (window.Nav) Nav.bindNativeBackButton();
    };

    function bindHeaderScroll() {
        const header = document.getElementById('appHeader');
        if (!header) return;
        const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    window.UI = UI;
})();
