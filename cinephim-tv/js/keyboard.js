/* CinePhim TV - Virtual keyboard (A-Z, 0-9, symbols) for TV remote */
(function () {
    'use strict';

    const LAYOUTS = {
        alpha: [
            ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', '@'],
            ['J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', '.'],
            ['S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '-', '_']
        ],
        num: [
            ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
            ['.', ',', ':', '/', '-', '_', '@', '#', '+', '='],
            ['(', ')', '%', '$', '&', '*', '!', '?', '"', "'"]
        ],
        sym: [
            ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'],
            ['_', '-', '+', '=', '[', ']', '{', '}', ';', ':'],
            ["'", '"', ',', '.', '/', '?', '\\', '|', '~', '`'],
            ['<', '>', '€', '₫', '°', '±', '×', '÷', '•', '…']
        ]
    };

    const MODE_LABELS = { alpha: 'Chữ cái', num: 'Số', sym: 'Ký hiệu' };
    const MODE_ORDER = ['alpha', 'num', 'sym'];

    let overlay = null;
    let panel = null;
    let previewText = null;
    let titleEl = null;
    let tabsEl = null;
    let keysEl = null;
    let session = null;

    function ensureOverlay() {
        if (overlay) return overlay;
        overlay = document.createElement('div');
        overlay.id = 'vkOverlay';
        overlay.className = 'overlay vk-overlay hidden';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = `
            <div class="vk-panel" role="dialog" aria-modal="true" aria-labelledby="vkTitle">
                <div class="vk-head">
                    <div class="vk-head-text">
                        <p class="eyebrow">Bàn phím ảo</p>
                        <h3 id="vkTitle">Nhập nội dung</h3>
                    </div>
                    <div class="vk-preview" id="vkPreview"><span class="vk-preview-text"></span><span class="vk-caret" aria-hidden="true"></span></div>
                </div>
                <div class="vk-tabs" id="vkTabs" data-nav-row="vk-tabs"></div>
                <div class="vk-keys" id="vkKeys"></div>
                <div class="vk-foot" data-nav-row="vk-foot">
                    <button type="button" class="vk-key vk-key-util" data-vk-action="case" aria-label="Chuyển sang chữ thường">ABC / abc</button>
                    <button type="button" class="vk-key vk-key-util" data-vk-action="backspace">${UI.icon('backspace')}<span>Xóa lùi</span></button>
                    <button type="button" class="vk-key vk-key-util" data-vk-action="space">Dấu cách</button>
                    <button type="button" class="vk-key vk-key-util" data-vk-action="clear">Xóa hết</button>
                    <button type="button" class="vk-key vk-key-primary" data-vk-action="done">${UI.icon('check')}<span>Xong</span></button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        panel = overlay.querySelector('.vk-panel');
        previewText = overlay.querySelector('.vk-preview-text');
        titleEl = overlay.querySelector('#vkTitle');
        tabsEl = overlay.querySelector('#vkTabs');
        keysEl = overlay.querySelector('#vkKeys');

        overlay.addEventListener('click', onOverlayClick);
        document.addEventListener('keydown', onPhysicalKeyDown, true);
        overlay.addEventListener('mousedown', (e) => {
            // Giữ focus TV trên bàn phím khi người dùng click chuột vào phím.
            if (e.target.closest && e.target.closest('.vk-key, .vk-tab')) e.preventDefault();
        });
        return overlay;
    }

    function renderTabs() {
        tabsEl.innerHTML = MODE_ORDER.map((mode) => {
            const active = session.mode === mode;
            return `<button type="button" class="vk-tab${active ? ' is-active' : ''}" data-vk-mode="${mode}" role="tab" aria-selected="${active}">${MODE_LABELS[mode]}</button>`;
        }).join('');
        const caseButton = overlay.querySelector('[data-vk-action="case"]');
        if (caseButton) {
            caseButton.hidden = session.mode !== 'alpha';
            caseButton.textContent = session.uppercase ? 'ABC / abc' : 'abc / ABC';
            caseButton.setAttribute('aria-label', session.uppercase ? 'Chuyển sang chữ thường' : 'Chuyển sang chữ hoa');
            caseButton.setAttribute('aria-pressed', String(!session.uppercase));
        }
    }

    function renderKeys(focusFirst) {
        const rows = (LAYOUTS[session.mode] || LAYOUTS.alpha).map((row) =>
            row.map((key) => session.mode === 'alpha'
                ? (session.uppercase ? key.toUpperCase() : key.toLowerCase())
                : key)
        );
        keysEl.innerHTML = rows.map((row, rowIndex) => {
            const keys = row.map((key, keyIndex) => {
                const autofocus = focusFirst && rowIndex === 0 && keyIndex === 0 ? ' data-autofocus' : '';
                return `<button type="button" class="vk-key" data-vk-key="${escapeHtml(key)}"${autofocus}>${escapeHtml(key)}</button>`;
            }).join('');
            return `<div class="vk-row" data-nav-row="vk-${session.mode}-r${rowIndex}">${keys}</div>`;
        }).join('');
        if (focusFirst && window.Nav) {
            const first = keysEl.querySelector('.vk-key');
            if (first) Nav.focus(first, { scroll: false });
        }
    }

    function updatePreview() {
        const value = session.value || '';
        const placeholder = session.placeholder || '';
        const hasValue = value.length > 0;
        previewText.textContent = hasValue ? (value.length > 64 ? '…' + value.slice(-63) : value) : placeholder;
        previewText.classList.toggle('is-placeholder', !hasValue);
        if (titleEl) titleEl.textContent = session.title || 'Nhập nội dung';
    }

    function applyValue(value) {
        session.value = value;
        if (session.input) {
            session.input.value = value;
            try { session.input.dispatchEvent(new Event('input', { bubbles: true })); } catch (err) { /* ignore */ }
        }
        if (typeof session.onChange === 'function') {
            try { session.onChange(value); } catch (err) { console.error(err); }
        }
        updatePreview();
    }

    function insertChar(char) {
        if (!session || !char) return;
        if (session.maxLength > 0 && session.value.length >= session.maxLength) {
            UI.toast(`Tối đa ${session.maxLength} ký tự.`, 'info', 1500);
            return;
        }
        applyValue(session.value + char);
    }

    function backspace() {
        if (!session || !session.value) return;
        applyValue(session.value.slice(0, -1));
    }

    function clearValue() {
        if (!session) return;
        applyValue('');
    }

    /* ------------------------- Điều hướng lưới riêng ------------------------ */
    // Hàng tab + các hàng phím + hàng chức năng dưới cùng, theo đúng thứ tự render.
    function gridRows() {
        if (!overlay) return [];
        const rows = [];
        const tabs = tabsEl ? Array.from(tabsEl.querySelectorAll('.vk-tab')) : [];
        if (tabs.length) rows.push(tabs);
        if (keysEl) {
            keysEl.querySelectorAll('.vk-row').forEach((row) => {
                const keys = Array.from(row.querySelectorAll('.vk-key'));
                if (keys.length) rows.push(keys);
            });
        }
        const foot = Array.from(overlay.querySelectorAll('.vk-foot .vk-key')).filter((el) => !el.hidden);
        if (foot.length) rows.push(foot);
        return rows;
    }

    function moveGrid(direction) {
        const rows = gridRows();
        if (!rows.length) return;
        const currentEl = (window.Nav && Nav.current) || document.activeElement;
        let r = -1;
        let c = -1;
        for (let i = 0; i < rows.length && r === -1; i++) {
            const idx = rows[i].indexOf(currentEl);
            if (idx !== -1) { r = i; c = idx; }
        }
        if (r === -1) {
            const first = (keysEl && keysEl.querySelector('.vk-key')) || rows[0][0];
            if (first && window.Nav) Nav.focus(first, { scroll: false });
            return;
        }
        let target = null;
        if (direction === 'left') {
            target = rows[r][Math.max(0, c - 1)];
        } else if (direction === 'right') {
            target = rows[r][Math.min(rows[r].length - 1, c + 1)];
        } else {
            const nr = direction === 'up' ? r - 1 : r + 1;
            if (nr < 0 || nr >= rows.length) return;
            // Chọn phím ở hàng mới có tâm ngang gần với phím hiện tại nhất (tối đa ~10 phím, không quét toàn trang).
            const curRect = rows[r][c].getBoundingClientRect();
            const curCenterX = curRect.left + curRect.width / 2;
            let bestDist = Infinity;
            for (const el of rows[nr]) {
                const rect = el.getBoundingClientRect();
                const dist = Math.abs(rect.left + rect.width / 2 - curCenterX);
                if (dist < bestDist) { bestDist = dist; target = el; }
            }
        }
        if (target && target !== currentEl && window.Nav) Nav.focus(target, { scroll: false });
    }

    // Nav uỷ quyền phím mũi tên cho bàn phím khi bàn phím đang là overlay trên cùng.
    function handleNavKey(key) {
        if (!session || !overlay || overlay.classList.contains('hidden')) return false;
        if (window.UI && UI.topOverlay && UI.topOverlay() !== overlay) return false;
        const dirs = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
        if (!dirs[key]) return false;
        moveGrid(dirs[key]);
        return true;
    }

    function switchMode(mode) {
        if (!session || !LAYOUTS[mode]) return;
        session.mode = mode;
        renderTabs();
        renderKeys(true);
    }

    function onOverlayClick(event) {
        if (!session) return;
        if (event.target === overlay) {
            UI.closeOverlay(overlay, { viaBack: true });
            return;
        }
        const modeBtn = event.target.closest('[data-vk-mode]');
        if (modeBtn) {
            switchMode(modeBtn.getAttribute('data-vk-mode'));
            return;
        }
        const keyBtn = event.target.closest('[data-vk-key]');
        if (keyBtn) {
            insertChar(keyBtn.getAttribute('data-vk-key'));
            return;
        }
        const actionBtn = event.target.closest('[data-vk-action]');
        if (actionBtn) {
            const action = actionBtn.getAttribute('data-vk-action');
            if (action === 'case') {
                session.uppercase = !session.uppercase;
                renderTabs();
                renderKeys(true);
            } else if (action === 'backspace') backspace();
            else if (action === 'space') insertChar(' ');
            else if (action === 'clear') clearValue();
            else if (action === 'done') UI.closeOverlay(overlay);
        }
    }

    function onPhysicalKeyDown(event) {
        if (!session || !overlay || overlay.classList.contains('hidden')) return;
        if (UI.topOverlay() !== overlay) return;
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target;
        if (target && target.tagName === 'INPUT' && !target.hasAttribute('data-vk')) return;
        if (event.key === 'Backspace') {
            event.preventDefault();
            backspace();
            return;
        }
        if (event.key && event.key.length === 1) {
            event.preventDefault();
            insertChar(event.key);
        }
    }

    function finishSession(closedSession, viaBack) {
        if (!closedSession) return;
        closedSession.active = false;
        if (session === closedSession) session = null;
        if (closedSession.input) {
            try { closedSession.input.dispatchEvent(new Event('change', { bubbles: true })); } catch (err) { /* ignore */ }
        }
        if (viaBack) {
            if (typeof closedSession.onCancel === 'function') {
                try { closedSession.onCancel(closedSession.value); } catch (err) { console.error(err); }
            }
        } else if (typeof closedSession.onDone === 'function') {
            try { closedSession.onDone(closedSession.value); } catch (err) { console.error(err); }
        }
    }

    function open(options = {}) {
        ensureOverlay();
        if (session && session.active) return;
        const input = options.input || null;
        const initialValue = options.value !== undefined ? String(options.value) : (input ? String(input.value || '') : '');
        const maxLength = options.maxLength || (input && input.maxLength > 0 ? input.maxLength : 120);
        const mode = LAYOUTS[options.mode] ? options.mode : 'alpha';
        const currentSession = {
            active: true,
            input,
            value: initialValue.slice(0, maxLength),
            maxLength,
            mode,
            uppercase: true,
            title: options.title || 'Nhập nội dung',
            placeholder: options.placeholder || 'Nhập nội dung…',
            onChange: options.onChange || null,
            onDone: options.onDone || null,
            onCancel: options.onCancel || null
        };
        session = currentSession;
        renderTabs();
        keysEl.innerHTML = '';
        renderKeys(false);
        updatePreview();
        UI.openOverlay(overlay, {
            initialFocus: '.vk-key',
            onClose: ({ viaBack }) => finishSession(currentSession, viaBack)
        });
        // UI.openOverlay tìm [data-autofocus] hoặc .vk-key đầu tiên; gán rõ ràng để chắc chắn.
        const firstKey = keysEl.querySelector('.vk-key');
        if (firstKey && window.Nav) Nav.focus(firstKey, { scroll: false });
    }

    const VirtualKeyboard = {
        open,
        handleKey: handleNavKey,
        openForInput(input) {
            if (!input) return;
            const label = input.getAttribute('data-vk-title') ||
                input.closest('.field')?.querySelector('.field-label')?.textContent ||
                input.getAttribute('aria-label') ||
                input.getAttribute('placeholder') ||
                'Nhập nội dung';
            open({
                input,
                value: input.value || '',
                title: label,
                placeholder: input.getAttribute('placeholder') || 'Nhập nội dung…',
                mode: input.getAttribute('data-vk-mode') || 'alpha',
                maxLength: input.maxLength > 0 ? input.maxLength : 120
            });
        },
        close() {
            if (overlay && !overlay.classList.contains('hidden')) UI.closeOverlay(overlay);
        }
    };

    window.VirtualKeyboard = VirtualKeyboard;
})();
