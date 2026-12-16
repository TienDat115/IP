/* CinePhim TV - Spatial navigation for D-pad / TV remote */
(function () {
    'use strict';

    const FOCUSABLE_SELECTOR = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])'
    ].join(',');

    let current = null;
    const memory = new Map(); // nav row id -> last focused element
    const NAV_KEYS = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right'
    };

    function isVisible(el) {
        if (!el || !el.isConnected) return false;
        if (el.disabled) return false;
        const style = window.getComputedStyle(el);
        if (!style || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 1 && rect.height > 1;
    }

    function getScope() {
        if (window.UI && typeof UI.topOverlay === 'function') {
            const top = UI.topOverlay();
            if (top) return top;
        }
        return document;
    }

    function getFocusable(root) {
        if (!root) return [];
        const list = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR));
        return list.filter((el) => {
            if (el.closest('[inert]')) return false;
            if (el.getAttribute('aria-hidden') === 'true') return false;
            return isVisible(el);
        });
    }

    function rowIdOf(el) {
        if (!el) return null;
        const row = el.closest('[data-nav-row]');
        return row ? row.getAttribute('data-nav-row') : null;
    }

    function setCurrent(el, { scroll = false } = {}) {
        if (!el) return;
        if (current && current !== el) current.classList.remove('focused');
        current = el;
        current.classList.add('focused');
        const rowId = rowIdOf(el);
        if (rowId) memory.set(rowId, el);
        if (scroll) scrollIntoView(el);
    }

    function scrollIntoView(el) {
        try {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        } catch (err) {
            try { el.scrollIntoView(); } catch (e) { /* ignore */ }
        }
    }

    function focusElement(el, { scroll = true } = {}) {
        if (!el || !isVisible(el)) return false;
        setCurrent(el, { scroll });
        try {
            el.focus({ preventScroll: true });
        } catch (err) {
            try { el.focus(); } catch (e) { /* ignore */ }
        }
        return true;
    }

    function focusInitial(root = getScope(), preferredSelector) {
        if (!root) return false;
        let target = null;
        if (preferredSelector) {
            let explicit = null;
            if (typeof preferredSelector === 'function') {
                try { explicit = preferredSelector(root); } catch (err) { explicit = null; }
            } else if (typeof preferredSelector === 'string') {
                explicit = root.querySelector(preferredSelector);
            } else {
                explicit = preferredSelector;
            }
            if (explicit && isVisible(explicit)) target = explicit;
        }
        if (!target) {
            const auto = root.querySelector('[data-autofocus]');
            if (auto && isVisible(auto)) target = auto;
        }
        if (!target) {
            const all = getFocusable(root);
            target = all[0] || null;
        }
        if (target) return focusElement(target, { scroll: true });
        return false;
    }

    function ensureFocus() {
        const scope = getScope();
        if (current && current.isConnected && isVisible(current) && scope.contains(current)) return true;
        return focusInitial(scope);
    }

    function activateCurrent() {
        let el = current;
        if (!el || !el.isConnected || !isVisible(el)) {
            ensureFocus();
            el = current;
        }
        if (!el) return;
        const tag = el.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            // Input readOnly có data-vk: click để mở bàn phím ảo (UI xử lý).
            if (el.hasAttribute('data-vk')) {
                el.click();
            } else {
                try { el.focus(); } catch (err) { /* ignore */ }
            }
            return;
        }
        try { el.click(); } catch (err) { console.warn('Không kích hoạt được phần tử:', err); }
    }

    function rectGap(a, b) {
        // Khoảng cách giữa 2 hình chữ nhật theo trục tương ứng (0 nếu chồng nhau).
        return Math.max(0, a - b);
    }

    function chooseBest(direction) {
        const scope = getScope();
        const all = getFocusable(scope);
        if (!all.length) return null;
        if (!current || !current.isConnected || !all.includes(current)) {
            return all[0];
        }

        const curRect = current.getBoundingClientRect();
        const curCenterX = curRect.left + curRect.width / 2;
        const curCenterY = curRect.top + curRect.height / 2;
        const curRow = rowIdOf(current);
        const vertical = direction === 'up' || direction === 'down';

        let best = null;
        let bestScore = Infinity;

        for (const el of all) {
            if (el === current) continue;
            const rowId = rowIdOf(el);
            if (vertical && rowId && rowId !== curRow) {
                const mem = memory.get(rowId);
                // Nếu hàng đã có phần tử nhớ và phần tử đó còn hiệu lực, chỉ xét nó để quay lại đúng cột cũ.
                if (mem && mem !== el && all.includes(mem)) continue;
            }

            const rect = el.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            let eligible = false;
            let primary = 0;
            let ortho = 0;

            if (direction === 'right') {
                eligible = rect.left >= curRect.left + Math.min(curRect.width, rect.width) * 0.35 && centerX > curCenterX + 2;
                primary = rectGap(rect.left, curRect.right);
                ortho = Math.max(0, curRect.top - rect.bottom, rect.top - curRect.bottom);
            } else if (direction === 'left') {
                eligible = rect.right <= curRect.right - Math.min(curRect.width, rect.width) * 0.35 && centerX < curCenterX - 2;
                primary = rectGap(curRect.left, rect.right);
                ortho = Math.max(0, curRect.top - rect.bottom, rect.top - curRect.bottom);
            } else if (direction === 'down') {
                eligible = rect.top >= curRect.top + Math.min(curRect.height, rect.height) * 0.3 && centerY > curCenterY + 2;
                primary = rectGap(rect.top, curRect.bottom);
                ortho = Math.max(0, curRect.left - rect.right, rect.left - curRect.right);
            } else if (direction === 'up') {
                eligible = rect.bottom <= curRect.bottom - Math.min(curRect.height, rect.height) * 0.3 && centerY < curCenterY - 2;
                primary = rectGap(curRect.top, rect.bottom);
                ortho = Math.max(0, curRect.left - rect.right, rect.left - curRect.right);
            }

            if (!eligible) continue;

            const score = primary + ortho * 4 + Math.abs(centerX - curCenterX) * 0.02 + Math.abs(centerY - curCenterY) * 0.02;
            if (score < bestScore - 0.01) {
                bestScore = score;
                best = el;
            }
        }
        return best;
    }

    function move(direction) {
        const target = chooseBest(direction);
        if (target) {
            focusElement(target, { scroll: true });
            return true;
        }
        return false;
    }

    function editFocusedInput(key) {
        const el = current;
        if (!el || !el.matches || !el.matches('input[data-vk], textarea[data-vk]')) return false;
        const max = parseInt(el.getAttribute('maxlength') || el.getAttribute('data-maxlength') || '0', 10);
        if (key === 'Backspace') {
            if (el.value.length === 0) return true;
            el.value = el.value.slice(0, -1);
        } else if (key.length === 1) {
            if (max > 0 && el.value.length >= max) return true;
            el.value += key;
        } else {
            return false;
        }
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (err) { /* ignore */ }
        return true;
    }

    function handleKey(key, event) {
        if (event && (event.ctrlKey || event.metaKey || event.altKey)) return false;

        if (NAV_KEYS[key]) {
            if (event) event.preventDefault();
            move(NAV_KEYS[key]);
            return true;
        }
        if (key === 'Enter') {
            if (event) event.preventDefault();
            activateCurrent();
            return true;
        }
        if (key === 'Escape' || key === 'Back' || key === 'BrowserBack' || key === 'GoBack') {
            if (event) event.preventDefault();
            handleBack();
            return true;
        }
        if (key === 'Backspace' || (typeof key === 'string' && key.length === 1)) {
            if (current && current.matches && current.matches('input[data-vk], textarea[data-vk]')) {
                if (editFocusedInput(key)) {
                    if (event) event.preventDefault();
                    return true;
                }
            }
        }
        return false;
    }

    function handleBack() {
        if (window.UI && typeof UI.handleBack === 'function' && UI.handleBack()) return;
        if (window.TVPage && typeof window.TVPage.onBack === 'function' && window.TVPage.onBack()) return;

        const path = window.location.pathname.split('/').pop() || 'index.html';
        const isHome = path === '' || path === 'index.html';
        if (isHome) {
            if (window.TVPage && typeof window.TVPage.onHomeBack === 'function') {
                window.TVPage.onHomeBack();
            } else if (window.UI && UI.confirmExit) {
                UI.confirmExit();
            }
            return;
        }

        let sameOriginReferrer = false;
        try {
            sameOriginReferrer = !!(document.referrer && new URL(document.referrer).origin === window.location.origin);
        } catch (err) { sameOriginReferrer = false; }

        if (sameOriginReferrer && window.history.length > 1) {
            window.history.back();
        } else {
            window.location.href = 'index.html';
        }
    }

    let backButtonBound = false;
    function bindNativeBackButton() {
        if (backButtonBound) return;
        backButtonBound = true;
        const appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
        if (appPlugin && typeof appPlugin.addListener === 'function') {
            try {
                appPlugin.addListener('backButton', () => { handleBack(); });
            } catch (err) {
                console.warn('Không gắn được nút Back native:', err);
            }
        }
    }

    const Nav = {
        get current() { return current; },
        getFocusable,
        getScope,
        isVisible,
        focus: focusElement,
        focusInitial,
        ensureFocus,
        move,
        handleKey,
        handleBack,
        confirmExit: handleBack,
        bindNativeBackButton,
        refreshMemory() { memory.clear(); }
    };

    window.Nav = Nav;

    // Native Android TV gọi hàm này cho các phím D-pad / OK đã được ánh xạ.
    window.__tvKey = function (key) {
        try { return handleKey(key); } catch (err) { console.error('Lỗi xử lý phím TV:', err); return false; }
    };

    document.addEventListener('keydown', function (event) {
        if (event.defaultPrevented) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const key = event.key;
        if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' ||
            key === 'Enter' || key === 'Escape' || key === 'Backspace') {
            // Không can thiệp ô nhập thường (không phải bàn phím ảo).
            const target = event.target;
            if (target && target.matches && target.matches('input:not([data-vk]), textarea:not([data-vk])')) return;
            handleKey(key, event);
            return;
        }
        if (key && key.length === 1) {
            if (current && current.matches && current.matches('input[data-vk], textarea[data-vk]')) {
                if (editFocusedInput(key)) event.preventDefault();
            }
        }
    });

    document.addEventListener('focusin', function (event) {
        const el = event.target && event.target.closest ? event.target.closest(FOCUSABLE_SELECTOR) : null;
        if (!el || !isVisible(el)) return;
        // Chỉ nhận focus nếu nằm trong scope hiện tại (tránh phần tử sau overlay).
        const scope = getScope();
        if (scope !== document && !scope.contains(el)) return;
        if (current !== el) setCurrent(el, { scroll: false });
    });

    document.addEventListener('mouseover', function (event) {
        const el = event.target && event.target.closest ? event.target.closest(FOCUSABLE_SELECTOR) : null;
        if (!el || !isVisible(el)) return;
        const scope = getScope();
        if (scope !== document && !scope.contains(el)) return;
        if (current !== el) {
            // Di chuột trên desktop cũng đồng bộ focus TV.
            setCurrent(el, { scroll: false });
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindNativeBackButton);
    } else {
        bindNativeBackButton();
    }
})();
