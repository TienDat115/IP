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
    // Chống xử lý trùng 1 lần bấm vật lý qua cả 2 đường: DOM keydown và cầu nối native __tvKey.
    let lastNavKey = '';
    let lastNavAt = 0;
    let lastNavFromEvent = false;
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

    // Bản tối ưu cho vòng nóng: đo rect 1 lần cho mọi ứng viên và tái sử dụng,
    // tránh getComputedStyle + đo lại rect cho từng phần tử ở mỗi lần bấm phím.
    function getMeasuredFocusable(root) {
        if (!root) return { list: [], rects: new Map(), set: new Set() };
        const nodes = root.querySelectorAll(FOCUSABLE_SELECTOR);
        const list = [];
        const rects = new Map();
        for (const el of nodes) {
            if (!el.isConnected || el.disabled) continue;
            if (el.closest('[inert]')) continue;
            if (el.getAttribute('aria-hidden') === 'true') continue;
            const rect = el.getBoundingClientRect();
            if (rect.width > 1 && rect.height > 1) {
                list.push(el);
                rects.set(el, rect);
            }
        }
        return { list, rects, set: new Set(list) };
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
        // Tức thì thay vì smooth: focus và khung hình luôn khớp nhau khi bấm nhanh liên tục.
        try {
            el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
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

    // Nhóm ứng viên theo hàng (data-nav-row, hoặc hàng thị giác theo top cho lưới không có data-nav-row)
    // rồi chỉ lấy hàng gần nhất theo chiều dọc để thu hẹp số ứng viên phải chấm điểm.
    function nearestRowCandidates(all, rects, curRect, curCenterY, direction) {
        const groups = new Map();
        for (const el of all) {
            const rect = rects.get(el);
            const key = rowIdOf(el) || ('__y' + Math.round(rect.top));
            let group = groups.get(key);
            if (!group) {
                group = { minTop: rect.top, maxBottom: rect.bottom, els: [] };
                groups.set(key, group);
            }
            if (rect.top < group.minTop) group.minTop = rect.top;
            if (rect.bottom > group.maxBottom) group.maxBottom = rect.bottom;
            group.els.push(el);
        }

        const curKey = rowIdOf(current) || ('__y' + Math.round(curRect.top));
        let bestGroup = null;
        let bestGap = Infinity;
        for (const [key, group] of groups) {
            if (key === curKey) continue;
            const centerY = (group.minTop + group.maxBottom) / 2;
            if (direction === 'down' && centerY <= curCenterY + 2) continue;
            if (direction === 'up' && centerY >= curCenterY - 2) continue;
            const gap = direction === 'down'
                ? group.minTop - curRect.bottom
                : curRect.top - group.maxBottom;
            if (gap < bestGap) {
                bestGap = gap;
                bestGroup = group;
            }
        }
        return bestGroup ? bestGroup.els : null;
    }

    function chooseBest(direction) {
        const scope = getScope();
        const measured = getMeasuredFocusable(scope);
        const all = measured.list;
        if (!all.length) return null;
        if (!current || !current.isConnected || !measured.set.has(current)) {
            return all[0];
        }

        const curRect = measured.rects.get(current) || current.getBoundingClientRect();
        const curCenterX = curRect.left + curRect.width / 2;
        const curCenterY = curRect.top + curRect.height / 2;
        const curRow = rowIdOf(current);
        const vertical = direction === 'up' || direction === 'down';

        // Chiều dọc: ưu tiên quét hàng gần nhất; không có ứng viên thì quét toàn bộ như cũ.
        let candidates = all;
        if (vertical) {
            const nearest = nearestRowCandidates(all, measured.rects, curRect, curCenterY, direction);
            if (nearest && nearest.length) candidates = nearest;
        }

        for (let attempt = 0; attempt < 2; attempt++) {
            const found = scanCandidates(candidates, measured, direction, curRect, curCenterX, curCenterY, curRow, vertical);
            if (found) return found;
            if (candidates === all) return null;
            candidates = all;
        }
        return null;
    }

    function scanCandidates(candidates, measured, direction, curRect, curCenterX, curCenterY, curRow, vertical) {
        let best = null;
        let bestScore = Infinity;

        for (const el of candidates) {
            if (el === current) continue;
            const rowId = rowIdOf(el);
            if (vertical && rowId && rowId !== curRow) {
                const mem = memory.get(rowId);
                // Nếu hàng đã có phần tử nhớ và phần tử đó còn hiệu lực, chỉ xét nó để quay lại đúng cột cũ.
                if (mem && mem !== el && measured.set.has(mem)) continue;
            }

            const rect = measured.rects.get(el);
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
        // Splash đồng bộ Firebase còn hiện: không điều hướng/ẩn phía sau.
        const splash = document.getElementById('appSplash');
        if (splash && !splash.classList.contains('is-hidden')) {
            if (event) event.preventDefault();
            return true;
        }
        if (event && (event.ctrlKey || event.metaKey || event.altKey)) return false;

        // Cùng một phím từ cả 2 nguồn khác nhau (keydown + __tvKey) trong thời gian ngắn chỉ tính 1 lần;
        // lặp phím từ cùng một nguồn (giữ phím) vẫn đi qua bình thường.
        if (NAV_KEYS[key] || key === 'Enter') {
            const now = Date.now();
            const fromEvent = !!event;
            if (lastNavKey === key && lastNavFromEvent !== fromEvent && now - lastNavAt < 60) return true;
            lastNavKey = key;
            lastNavAt = now;
            lastNavFromEvent = fromEvent;
        }

        // Bàn phím ảo đang mở: để bàn phím tự điều hướng theo lưới hàng-cột.
        if ((NAV_KEYS[key]) && window.VirtualKeyboard && typeof VirtualKeyboard.handleKey === 'function' && VirtualKeyboard.handleKey(key)) {
            return true;
        }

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
