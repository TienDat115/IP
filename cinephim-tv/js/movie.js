/* CinePhim TV - Chi tiết phim: tập phim, server, trình phát toàn màn hình, ghi chú, chuột ảo */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;
    const params = new URLSearchParams(window.location.search);
    const slug = (params.get('slug') || '').trim();
    const autoPlay = params.get('play') === '1';

    const detailRoot = document.getElementById('detailRoot');
    const episodesSection = document.getElementById('episodesSection');
    const episodesNote = document.getElementById('episodesNote');
    const serverTabs = document.getElementById('serverTabs');
    const episodeGrid = document.getElementById('episodeGrid');
    const relatedSection = document.getElementById('relatedSection');
    const relatedTitle = document.getElementById('relatedTitle');
    const relatedTrack = document.getElementById('relatedTrack');

    const playerOverlay = document.getElementById('playerOverlay');
    const playerFrameWrap = document.getElementById('playerFrameWrap');
    const playerToolbar = document.getElementById('playerToolbar');
    const playerTitle = document.getElementById('playerTitle');
    const playerSub = document.getElementById('playerSub');
    const playerPrev = document.getElementById('playerPrev');
    const playerNext = document.getElementById('playerNext');
    const playerMouse = document.getElementById('playerMouse');
    const playerHideToggle = document.getElementById('playerHideToggle');
    const playerHideLabel = document.getElementById('playerHideLabel');
    const playerExit = document.getElementById('playerExit');
    const pointerEl = document.getElementById('tvPointer');
    const pointerHint = document.getElementById('pointerHint');

    const noteOverlay = document.getElementById('noteOverlay');
    const noteEpisode = document.getElementById('noteEpisode');
    const noteText = document.getElementById('noteText');
    const noteError = document.getElementById('noteError');
    const noteSub = document.getElementById('noteSub');
    const noteDelete = document.getElementById('noteDelete');
    const noteSave = document.getElementById('noteSave');
    const noteCancel = document.getElementById('noteCancel');
    const noteClose = document.getElementById('noteClose');

    let movie = null;
    let selectedServerIndex = 0;
    let manualServerChoice = false;
    let activeEpisode = null;
    let playerOpen = false;
    let pointerActive = false;
    let playerToolbarTimer = null;
    let toolbarLockedHidden = false;
    const PLAYER_TOOLBAR_HIDE_MS = 3000;

    window.TVPage = {};

    function getTvRemote() {
        try {
            return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TvRemote) || null;
        } catch (err) {
            return null;
        }
    }

    /* ----------------------------- Detail render --------------------------- */

    function chipList(items) {
        if (!items || !items.length) return '';
        return items.map((item) => `<a class="chip" href="${esc(item.href)}">${esc(item.name)}</a>`).join('');
    }

    function buildCategoryLinks() {
        if (!movie) return [];
        const names = movie.categoryNames || [];
        const slugs = movie.categorySlugs || [];
        const max = Math.max(names.length, slugs.length);
        const out = [];
        const seen = new Set();
        for (let i = 0; i < max; i++) {
            const name = names[i] || (slugs[i] && (window.SLUG_TO_CATEGORY[slugs[i]] || slugs[i]));
            const s = slugs[i] || (name ? window.slugify(name) : '');
            if (!name || !s || seen.has(s)) continue;
            seen.add(s);
            out.push({ name, href: `browse.html?category=${encodeURIComponent(s)}` });
        }
        return out.slice(0, 6);
    }

    function buildCountryLinks() {
        if (!movie) return [];
        const names = movie.countryNames || [];
        const slugs = movie.countrySlugs || [];
        const max = Math.max(names.length, slugs.length);
        const out = [];
        const seen = new Set();
        for (let i = 0; i < max; i++) {
            const name = names[i] || (slugs[i] && (window.SLUG_TO_COUNTRY[slugs[i]] || slugs[i]));
            const s = slugs[i] || (name ? window.slugify(name) : '');
            if (!name || !s || seen.has(s)) continue;
            seen.add(s);
            out.push({ name, href: `browse.html?country=${encodeURIComponent(s)}` });
        }
        return out.slice(0, 5);
    }

    function renderDetail() {
        const poster = movie.poster_url || movie.thumb_url || '';
        const backdrop = movie.thumb_url || movie.poster_url || '';
        const desc = window.stripHtml(movie.content || movie.description || '');
        const year = movie.year ? `<span class="badge">${esc(movie.year)}</span>` : '';
        const quality = movie.quality ? `<span class="badge badge-quality">${esc(movie.quality)}</span>` : '';
        const lang = movie.language ? `<span class="badge badge-muted">${esc(movie.language)}</span>` : '';
        const epLabel = window.shortEpisodeLabel(movie);
        const ep = epLabel ? `<span class="badge badge-ep">${esc(epLabel)}</span>` : '';
        const typeLabel = movie.movieType === 'phim-bo' ? 'Phim bộ' : (movie.movieType === 'phim-le' ? 'Phim lẻ' : '');
        const typeBadge = typeLabel ? `<span class="badge badge-muted">${typeLabel}</span>` : '';
        const timeBadge = movie.time ? `<span class="badge badge-muted">${esc(movie.time)}</span>` : '';
        const director = window.stripHtml(movie.director || '');
        const casts = window.stripHtml(movie.casts || '');
        const categories = buildCategoryLinks();
        const countries = buildCountryLinks();
        const longDesc = desc.length > 230;

        detailRoot.innerHTML = `
            <div class="movie-hero">
                <div class="movie-hero-bg"${backdrop ? ` style="background-image:url('${esc(backdrop).replace(/'/g, '%27')}')"` : ''}></div>
                <div class="detail-poster">
                    <img src="${esc(poster)}" alt="${esc(movie.name || '')}" onerror="imgFallback(this)">
                </div>
                <div class="detail-info">
                    <p class="eyebrow">Thông tin phim</p>
                    <h1 class="detail-title">${esc(movie.name || movie.title || '')}</h1>
                    ${movie.origin_name ? `<p class="detail-origin">${esc(movie.origin_name)}</p>` : ''}
                    <div class="detail-meta">${year}${quality}${ep}${typeBadge}${timeBadge}${lang}</div>
                    ${desc ? `<p class="detail-desc" id="detailDesc">${esc(desc)}</p>` : ''}
                    ${longDesc ? `<button type="button" class="detail-desc-toggle" id="descToggle">Xem thêm</button>` : ''}
                    <div class="detail-credits">
                        ${director ? `<div><strong>Đạo diễn:</strong> ${esc(director)}</div>` : ''}
                        ${casts ? `<div><strong>Diễn viên:</strong> ${esc(casts)}</div>` : ''}
                        ${categories.length ? `<div class="chip-row" style="padding: 0.25rem 0 0"><span class="chip-row-label">Thể loại:</span>${chipList(categories)}</div>` : ''}
                        ${countries.length ? `<div class="chip-row" style="padding: 0.25rem 0 0"><span class="chip-row-label">Quốc gia:</span>${chipList(countries)}</div>` : ''}
                    </div>
                    <div class="detail-actions">
                        <button type="button" class="btn btn-primary" id="btnPlay">${UI.icon('play')}<span>Xem ngay</span></button>
                        <button type="button" class="btn btn-secondary" id="btnFavorite">${UI.icon('heart')}<span>Yêu thích</span></button>
                        <button type="button" class="btn btn-secondary" id="btnPin">${UI.icon('pin')}<span>Ghim phim</span></button>
                        <button type="button" class="btn btn-secondary" id="btnNote">${UI.icon('note')}<span>Ghi chú</span></button>
                    </div>
                    <div class="detail-note-card" id="noteCard" hidden></div>
                </div>
            </div>`;
    }

    function updateActionButtons() {
        if (!movie) return;
        const favBtn = document.getElementById('btnFavorite');
        if (favBtn) {
            const fav = Store.isFavorite(movie.slug);
            favBtn.classList.toggle('is-active', fav);
            favBtn.innerHTML = `${UI.icon('heart')}<span>${fav ? 'Đã yêu thích' : 'Yêu thích'}</span>`;
        }
        const pinBtn = document.getElementById('btnPin');
        if (pinBtn) {
            const pinned = Store.isPinned(movie.slug);
            pinBtn.classList.toggle('is-active', pinned);
            pinBtn.innerHTML = `${UI.icon('pin')}<span>${pinned ? 'Đã ghim' : 'Ghim phim'}</span>`;
        }
    }

    function updateNoteCard() {
        if (!movie) return;
        const card = document.getElementById('noteCard');
        if (!card) return;
        const hadFocus = document.activeElement && document.activeElement.id === 'noteCardEdit';
        const note = Store.getNoteForMovie(movie.slug);
        if (!note) {
            card.hidden = true;
            card.innerHTML = '';
            if (hadFocus && window.Nav) {
                const btn = document.getElementById('btnNote');
                if (btn) Nav.focus(btn, { scroll: false });
            }
            return;
        }
        card.hidden = false;
        card.innerHTML = `
            <div style="flex: 1 1 auto; min-width: 0">
                ${UI.icon('note')} <strong style="color: var(--gold)">Ghi chú của bạn:</strong>
                ${note.episodeNumber ? `<span class="badge badge-muted" style="margin: 0 0.25rem">Tập ${esc(note.episodeNumber)}</span>` : ''}
                <span style="white-space: pre-wrap; word-break: break-word; color: var(--text-soft)">${esc(note.note || '')}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="noteCardEdit">${UI.icon('edit')}<span>Sửa ghi chú</span></button>`;
        if (hadFocus && window.Nav) {
            const newBtn = card.querySelector('#noteCardEdit');
            if (newBtn) Nav.focus(newBtn, { scroll: false });
        }
    }

    /* ------------------------------- Episodes ------------------------------ */

    function servers() {
        return (movie && movie.episodes) || [];
    }

    function findHistoryTarget() {
        if (!movie) return null;
        const list = servers();
        if (!list.length) return null;
        const h = Store.getHistoryForMovie(movie.slug);
        if (!h) return null;
        let si = Number(h.serverIndex);
        if (!Number.isFinite(si) || si < 0 || si >= list.length) si = 0;
        const matches = (ep) => ep && ((h.episodeSlug && ep.slug === h.episodeSlug) || (h.episodeName && ep.name === h.episodeName));
        let items = list[si].items || [];
        let ei = items.findIndex(matches);
        if (ei < 0) {
            for (let s = 0; s < list.length; s++) {
                const idx = (list[s].items || []).findIndex(matches);
                if (idx >= 0) { si = s; ei = idx; break; }
            }
        }
        if (ei < 0) ei = 0;
        return { serverIndex: si, episodeIndex: ei, fromHistory: true };
    }

    function findInitialTarget() {
        const list = servers();
        if (!list.length) return null;
        const epSlug = params.get('ep');
        const serverParam = params.get('server');
        const explicitServer = serverParam !== null && serverParam !== '' ? Number(serverParam) : null;
        if (epSlug) {
            const order = (Number.isFinite(explicitServer) && list[explicitServer])
                ? [explicitServer, ...list.map((_, i) => i).filter((i) => i !== explicitServer)]
                : list.map((_, i) => i);
            for (const s of order) {
                const idx = (list[s].items || []).findIndex((ep) => ep.slug === epSlug || ep.name === epSlug);
                if (idx >= 0) return { serverIndex: s, episodeIndex: idx, fromHistory: false };
            }
        }
        if (explicitServer !== null && Number.isFinite(explicitServer) && list[explicitServer]) {
            return { serverIndex: explicitServer, episodeIndex: 0, fromHistory: false };
        }
        const hist = findHistoryTarget();
        if (hist) return hist;
        return { serverIndex: 0, episodeIndex: 0, fromHistory: false };
    }

    function computeDefaultTarget() {
        const list = servers();
        if (!list.length) return null;
        const hist = findHistoryTarget();
        if (!manualServerChoice && hist) return hist;
        let si = selectedServerIndex;
        if (!list[si]) si = 0;
        if (hist && hist.serverIndex === si) return hist;
        return { serverIndex: si, episodeIndex: 0, fromHistory: false };
    }

    function updatePlayButton() {
        if (!movie) return;
        const btn = document.getElementById('btnPlay');
        if (!btn) return;
        const list = servers();
        if (!list.length) {
            btn.disabled = true;
            btn.innerHTML = `${UI.icon('play')}<span>Chưa có tập phim</span>`;
            return;
        }
        btn.disabled = false;
        const target = computeDefaultTarget();
        const ep = target && list[target.serverIndex] && list[target.serverIndex].items[target.episodeIndex];
        const label = (target && target.fromHistory && ep) ? `Xem tiếp ${ep.name || 'tập phim'}` : 'Xem ngay';
        btn.innerHTML = `${UI.icon('play')}<span>${esc(label)}</span>`;
    }

    function isEpisodeCurrent(si, ei) {
        if (!movie) return false;
        if (activeEpisode && activeEpisode.serverIndex === si && activeEpisode.episodeIndex === ei) return true;
        const h = Store.getHistoryForMovie(movie.slug);
        if (!h) return false;
        const list = servers();
        const ep = list[si] && list[si].items && list[si].items[ei];
        if (!ep) return false;
        const hsi = Number.isFinite(Number(h.serverIndex)) ? Number(h.serverIndex) : 0;
        if (hsi !== si) return false;
        return !!((h.episodeSlug && ep.slug === h.episodeSlug) || (h.episodeName && ep.name === h.episodeName));
    }

    function renderServerTabs() {
        const list = servers();
        serverTabs.innerHTML = list.map((server, i) => {
            const active = i === selectedServerIndex;
            return `<button type="button" class="server-tab${active ? ' is-active' : ''}" data-server-index="${i}" role="tab" aria-selected="${active}">${esc(server.server_name || ('Server ' + (i + 1)))}</button>`;
        }).join('');
    }

    function renderEpisodeGrid() {
        const list = servers();
        const server = list[selectedServerIndex] || list[0];
        if (!server) {
            episodeGrid.innerHTML = '';
            return;
        }
        episodeGrid.innerHTML = (server.items || []).map((ep, i) => ({ ep, i })).reverse().map(({ ep, i }) => {
            const current = isEpisodeCurrent(selectedServerIndex, i);
            return `<button type="button" class="episode-btn${current ? ' is-current' : ''}" data-episode-index="${i}" title="${esc(ep.name || '')}">${esc(ep.name || ('Tập ' + (i + 1)))}</button>`;
        }).join('');
    }

    function updateEpisodeHighlights() {
        if (!episodeGrid) return;
        episodeGrid.querySelectorAll('.episode-btn').forEach((btn) => {
            const idx = Number(btn.getAttribute('data-episode-index'));
            btn.classList.toggle('is-current', isEpisodeCurrent(selectedServerIndex, idx));
        });
    }

    function renderEpisodes() {
        if (!movie) return;
        const list = servers();
        if (!list.length) {
            episodesSection.hidden = true;
            return;
        }
        episodesSection.hidden = false;
        const total = list.reduce((sum, s) => sum + (s.items ? s.items.length : 0), 0);
        episodesNote.textContent = `${list.length} server • ${total} tập`;
        renderServerTabs();
        renderEpisodeGrid();
    }

    serverTabs.addEventListener('click', (event) => {
        const tab = event.target.closest('[data-server-index]');
        if (!tab || !movie) return;
        const idx = Number(tab.getAttribute('data-server-index'));
        if (!Number.isFinite(idx) || !servers()[idx]) return;
        selectedServerIndex = idx;
        manualServerChoice = true;
        renderServerTabs();
        renderEpisodeGrid();
        updatePlayButton();
    });

    episodeGrid.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-episode-index]');
        if (!btn || !movie) return;
        const ei = Number(btn.getAttribute('data-episode-index'));
        playEpisode(selectedServerIndex, ei, { returnFocus: btn });
    });

    /* ------------------------------ Player overlay ------------------------- */

    function pointerSupported() {
        const tv = getTvRemote();
        return !!(tv && typeof tv.enterPointerMode === 'function');
    }

    /* Thanh công cụ trình phát tự ẩn sau 3 giây như player TV */
    function clearPlayerToolbarTimer() {
        if (playerToolbarTimer) {
            clearTimeout(playerToolbarTimer);
            playerToolbarTimer = null;
        }
    }

    function hidePlayerToolbar() {
        clearPlayerToolbarTimer();
        if (playerOpen && !pointerActive) playerToolbar.classList.add('is-hidden');
    }

    function showPlayerToolbar() {
        if (!playerOpen || pointerActive || toolbarLockedHidden) return;
        playerToolbar.classList.remove('is-hidden');
        clearPlayerToolbarTimer();
        playerToolbarTimer = setTimeout(hidePlayerToolbar, PLAYER_TOOLBAR_HIDE_MS);
    }

    function updatePlayerHideToggle() {
        if (!playerHideToggle) return;
        playerHideToggle.classList.toggle('is-active', toolbarLockedHidden);
        playerHideToggle.setAttribute('aria-pressed', String(toolbarLockedHidden));
        playerHideToggle.setAttribute('aria-label', toolbarLockedHidden ? 'Hiện thanh công cụ' : 'Luôn ẩn thanh công cụ');
        if (playerHideLabel) playerHideLabel.textContent = toolbarLockedHidden ? 'Hiện thanh' : 'Ẩn luôn';
    }

    // Khóa ẩn thanh công cụ: không tự hiện lại sau 3 giây và phím mũi tên không đánh thức.
    // Nhấn OK để mở khóa + hiện thanh; Back vẫn thoát trình phát như thường.
    function setToolbarLockedHidden(locked) {
        toolbarLockedHidden = !!locked;
        updatePlayerHideToggle();
        if (toolbarLockedHidden) {
            clearPlayerToolbarTimer();
            playerToolbar.classList.add('is-hidden');
            UI.toast('Đã luôn ẩn thanh công cụ. Nhấn OK để hiện lại.', 'info', 2800);
        }
    }

    function playerToolbarVisible() {
        return !playerToolbar.classList.contains('is-hidden');
    }

    // Phím D-pad/OK khi thanh đang ẩn: hiện lại và nuốt phím (tránh kích hoạt nút không thấy).
    // Khi thanh đang hiện: chỉ đặt lại hẹn giờ 3 giây rồi để Nav xử lý bình thường.
    function handlePlayerToolbarKey(key) {
        if (!playerOpen || pointerActive) return false;
        if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Enter') return false;
        if (window.UI && typeof UI.topOverlay === 'function' && UI.topOverlay() !== playerOverlay) return false;
        if (toolbarLockedHidden) {
            if (key === 'Enter') {
                setToolbarLockedHidden(false);
                showPlayerToolbar();
            }
            return true;
        }
        const wasHidden = !playerToolbarVisible();
        showPlayerToolbar();
        return wasHidden;
    }

    function updatePlayerButtons({ keepFocus = true } = {}) {
        if (!activeEpisode) return;
        const list = servers();
        const server = list[activeEpisode.serverIndex];
        const items = (server && server.items) || [];
        const idx = activeEpisode.episodeIndex;
        const prevDisabled = idx <= 0;
        const nextDisabled = idx >= items.length - 1;
        const focused = window.Nav ? Nav.current : null;
        playerPrev.disabled = prevDisabled;
        playerNext.disabled = nextDisabled;
        if (!keepFocus || !window.Nav || !focused) return;
        if (focused === playerPrev && prevDisabled) {
            const fallback = !nextDisabled ? playerNext : playerExit;
            if (fallback && window.Nav.isVisible(fallback)) Nav.focus(fallback, { scroll: false });
        } else if (focused === playerNext && nextDisabled) {
            const fallback = !prevDisabled ? playerPrev : playerExit;
            if (fallback && window.Nav.isVisible(fallback)) Nav.focus(fallback, { scroll: false });
        }
    }

    function updatePlayerHeader() {
        if (!movie || !activeEpisode) return;
        const list = servers();
        const server = list[activeEpisode.serverIndex];
        const ep = server && server.items && server.items[activeEpisode.episodeIndex];
        if (!server || !ep) return;
        playerTitle.textContent = movie.name || '';
        playerSub.textContent = `${server.server_name || 'Server'} • ${ep.name || 'Tập phim'}`;
    }

    function activeEpisodeIsCurrent() {
        return !!activeEpisode;
    }

    function loadPlayerFrame(embed) {
        playerFrameWrap.innerHTML = `
            <iframe id="playerFrame" src="${esc(embed)}" allowfullscreen
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                referrerpolicy="no-referrer-when-downgrade" title="Trình phát phim"></iframe>
            <div class="player-loading" id="playerLoading"><span class="spinner"></span><span>Đang tải trình phát…</span></div>`;
        const frame = document.getElementById('playerFrame');
        const hideLoading = () => {
            const loading = document.getElementById('playerLoading');
            if (loading) loading.remove();
        };
        if (frame) {
            frame.addEventListener('load', () => setTimeout(hideLoading, 220));
        }
        setTimeout(hideLoading, 9000);
    }

    function playEpisode(serverIndex, episodeIndex, options = {}) {
        if (!movie) return;
        const list = servers();
        const server = list[serverIndex];
        const ep = server && server.items && server.items[episodeIndex];
        if (!server || !ep) return;
        const embed = ep.embed || ep.m3u8 || '';
        if (!embed) {
            UI.toast('Tập này chưa có link phát. Vui lòng chọn tập khác.', 'error');
            return;
        }

        activeEpisode = { serverIndex, episodeIndex };
        selectedServerIndex = serverIndex;
        manualServerChoice = false;

        if (list.length) {
            renderServerTabs();
            renderEpisodeGrid();
        }
        updatePlayButton();
        updatePlayerHeader();
        loadPlayerFrame(embed);

        if (!playerOpen) {
            playerOpen = true;
            pointerActive = false;
            showPlayerToolbar();
            playerMouse.classList.remove('is-active');
            const freshEpisodeBtn = episodeGrid.querySelector(`.episode-btn[data-episode-index="${episodeIndex}"]`);
            const returnFocusEl = (options.returnFocus && options.returnFocus.isConnected)
                ? options.returnFocus
                : (freshEpisodeBtn || document.getElementById('btnPlay') || undefined);
            UI.openOverlay(playerOverlay, {
                initialFocus: '#playerMouse',
                returnFocus: returnFocusEl,
                onClose: handlePlayerClosed
            });
            updatePlayerButtons({ keepFocus: false });
        } else {
            showPlayerToolbar();
            updatePlayerButtons({ keepFocus: true });
        }

        // Ghi lịch sử xem (local + Firebase nếu đã đăng nhập).
        Store.recordWatch(movie, {
            episodeSlug: ep.slug,
            episodeName: ep.name,
            serverIndex,
            serverName: server.server_name || 'Server 1',
            videoUrl: embed
        }).catch((err) => console.warn('Không ghi được lịch sử xem:', err));
    }

    function handlePlayerClosed() {
        clearPlayerToolbarTimer();
        toolbarLockedHidden = false;
        updatePlayerHideToggle();
        const hadPointer = pointerActive;
        playerOpen = false;
        pointerActive = false;
        pointerEl.classList.remove('is-active');
        pointerHint.classList.remove('is-visible');
        playerMouse.classList.remove('is-active');
        playerToolbar.classList.remove('is-hidden');
        playerFrameWrap.innerHTML = '';
        const tv = getTvRemote();
        if (tv && typeof tv.exitPointerMode === 'function') {
            try { tv.exitPointerMode().catch(() => {}); } catch (err) { /* ignore */ }
        }
        if (hadPointer) { /* không cần làm gì thêm */ }
        updatePlayButton();
        updateEpisodeHighlights();
    }

    playerPrev.addEventListener('click', () => {
        if (!activeEpisode || playerPrev.disabled) return;
        if (activeEpisode.episodeIndex > 0) {
            playEpisode(activeEpisode.serverIndex, activeEpisode.episodeIndex - 1);
        }
    });

    playerNext.addEventListener('click', () => {
        if (!activeEpisode || playerNext.disabled) return;
        const list = servers();
        const server = list[activeEpisode.serverIndex];
        const items = (server && server.items) || [];
        if (activeEpisode.episodeIndex < items.length - 1) {
            playEpisode(activeEpisode.serverIndex, activeEpisode.episodeIndex + 1);
        }
    });

    playerExit.addEventListener('click', () => {
        if (!playerOverlay.classList.contains('hidden')) UI.closeOverlay(playerOverlay);
    });

    if (playerHideToggle) {
        playerHideToggle.addEventListener('click', () => {
            if (toolbarLockedHidden) {
                setToolbarLockedHidden(false);
                showPlayerToolbar();
            } else {
                setToolbarLockedHidden(true);
            }
        });
    }

    /* ------------------------------- Virtual mouse ------------------------- */

    async function enterPointerMode() {
        if (pointerActive) return;
        if (!pointerSupported()) {
            UI.toast('Chuột ảo chỉ hoạt động trên ứng dụng Android TV. Trên trình duyệt, hãy dùng chuột trực tiếp.', 'info', 3600);
            return;
        }
        pointerActive = true;
        clearPlayerToolbarTimer();
        playerToolbar.classList.add('is-hidden');
        playerMouse.classList.add('is-active');
        pointerEl.classList.add('is-active');
        pointerHint.classList.add('is-visible');
        try {
            await getTvRemote().enterPointerMode();
        } catch (err) {
            console.warn('Không bật được chuột ảo:', err);
            pointerActive = false;
            showPlayerToolbar();
            playerMouse.classList.remove('is-active');
            pointerEl.classList.remove('is-active');
            pointerHint.classList.remove('is-visible');
            UI.toast('Không bật được chuột ảo trên thiết bị này.', 'error');
        }
    }

    function exitPointerMode(fromNative) {
        pointerActive = false;
        pointerEl.classList.remove('is-active');
        pointerHint.classList.remove('is-visible');
        playerMouse.classList.remove('is-active');
        if (playerOverlay.classList.contains('hidden')) {
            if (!fromNative) {
                const tv = getTvRemote();
                if (tv && typeof tv.exitPointerMode === 'function') {
                    try { tv.exitPointerMode().catch(() => {}); } catch (err) { /* ignore */ }
                }
            }
            return;
        }
        showPlayerToolbar();
        if (!fromNative) {
            const tv = getTvRemote();
            if (tv && typeof tv.exitPointerMode === 'function') {
                try { tv.exitPointerMode().catch(() => {}); } catch (err) { /* ignore */ }
            }
        }
        if (window.Nav) Nav.focus(playerMouse, { scroll: false });
    }

    playerMouse.addEventListener('click', () => {
        if (pointerActive) exitPointerMode(false);
        else enterPointerMode();
    });

    // Native Android gọi các hàm này khi điều khiển chuột ảo.
    window.__tvPointer = {
        move(xNorm, yNorm) {
            const x = Math.min(1, Math.max(0, Number(xNorm) || 0));
            const y = Math.min(1, Math.max(0, Number(yNorm) || 0));
            pointerEl.style.left = (x * 100) + '%';
            pointerEl.style.top = (y * 100) + '%';
            pointerEl.classList.add('is-active');
        },
        hide() {
            pointerEl.classList.remove('is-active');
        }
    };

    window.__tvPointerExit = function () {
        exitPointerMode(true);
    };

    // Phím media (next/prev) trên remote TV.
    window.__tvMediaKey = function (action) {
        if (!playerOpen || !activeEpisode) return;
        if (action === 'next' && !playerNext.disabled) playerNext.click();
        else if (action === 'prev' && !playerPrev.disabled) playerPrev.click();
    };

    // Hiện lại thanh công cụ khi nhấn D-pad/OK lúc thanh đang ẩn (app native gọi __tvKey,
    // bàn phím vật lý chạy qua DOM capture trước Nav).
    const baseTvKey = window.__tvKey;
    if (typeof baseTvKey === 'function') {
        window.__tvKey = function (key) {
            if (handlePlayerToolbarKey(key)) return true;
            return baseTvKey(key);
        };
    }
    document.addEventListener('keydown', (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (handlePlayerToolbarKey(event.key)) {
            event.preventDefault();
            event.stopPropagation();
        }
    }, true);
    playerOverlay.addEventListener('mousemove', () => {
        if (playerOpen && !pointerActive && !toolbarLockedHidden) showPlayerToolbar();
    });

    /* --------------------------------- Notes ------------------------------- */

    function openNotes() {
        if (!movie) return;
        const existing = Store.getNoteForMovie(movie.slug);
        noteEpisode.value = existing ? (existing.episodeNumber || '') : '';
        noteText.value = existing ? (existing.note || '') : '';
        noteError.textContent = '';
        noteSub.textContent = `${movie.name || ''} • ${existing ? 'Cập nhật ghi chú đã lưu' : 'Ghi lại tập đang xem và mốc thời gian để xem tiếp sau.'}`;
        noteDelete.hidden = !existing;
        UI.openOverlay(noteOverlay, {
            initialFocus: '#noteEpisode',
            returnFocus: document.getElementById('btnNote')
        });
    }

    async function saveNote() {
        if (!movie) return;
        const epValue = noteEpisode.value.trim();
        const textValue = noteText.value.trim();
        noteError.textContent = '';
        noteSave.disabled = true;
        try {
            await Store.saveNoteForMovie(movie, epValue, textValue);
            updateNoteCard();
            UI.closeOverlay(noteOverlay);
            UI.toast(epValue || textValue ? 'Đã lưu ghi chú.' : 'Đã xóa ghi chú.', 'success', 1800);
        } catch (err) {
            console.warn('Lỗi lưu ghi chú:', err);
            noteError.textContent = 'Không lưu được ghi chú: ' + (err.message || 'vui lòng thử lại.');
        } finally {
            noteSave.disabled = false;
        }
    }

    async function deleteNote() {
        if (!movie) return;
        const existing = Store.getNoteForMovie(movie.slug);
        if (!existing) return;
        const ok = await UI.confirm({
            title: 'Xóa ghi chú?',
            message: 'Ghi chú thời gian của phim này sẽ bị xóa. Bạn có chắc không?',
            confirmText: 'Xóa ghi chú',
            cancelText: 'Giữ lại',
            danger: true
        });
        if (!ok) return;
        try {
            if (existing.id) await Store.deleteNoteById(existing.id);
            else await Store.saveNoteForMovie(movie, '', '');
            updateNoteCard();
            UI.closeOverlay(noteOverlay);
            UI.toast('Đã xóa ghi chú.', 'success', 1800);
        } catch (err) {
            console.warn('Lỗi xóa ghi chú:', err);
            noteError.textContent = 'Không xóa được ghi chú: ' + (err.message || 'vui lòng thử lại.');
        }
    }

    noteCancel.addEventListener('click', () => UI.closeOverlay(noteOverlay));
    noteClose.addEventListener('click', () => UI.closeOverlay(noteOverlay));
    noteSave.addEventListener('click', saveNote);
    noteDelete.addEventListener('click', deleteNote);

    /* --------------------------- Detail click events ----------------------- */

    detailRoot.addEventListener('click', async (event) => {
        if (!movie) return;

        if (event.target.closest('#btnPlay')) {
            const target = computeDefaultTarget();
            if (!target) {
                UI.toast('Phim này chưa có tập phim để phát.', 'info');
                return;
            }
            playEpisode(target.serverIndex, target.episodeIndex, {
                returnFocus: document.getElementById('btnPlay') || undefined
            });
            return;
        }

        if (event.target.closest('#btnFavorite')) {
            const btn = document.getElementById('btnFavorite');
            if (btn) btn.disabled = true;
            try {
                const added = await Store.toggleFavorite(movie);
                UI.toast(added ? 'Đã thêm vào Yêu thích.' : 'Đã bỏ khỏi Yêu thích.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi yêu thích:', err);
                UI.toast(err.message || 'Không cập nhật được Yêu thích. Vui lòng thử lại.', 'error');
            } finally {
                if (btn) btn.disabled = false;
                updateActionButtons();
            }
            return;
        }

        if (event.target.closest('#btnPin')) {
            const btn = document.getElementById('btnPin');
            if (btn) btn.disabled = true;
            try {
                const pinned = await Store.togglePinned(movie);
                UI.toast(pinned ? 'Đã ghim phim.' : 'Đã bỏ ghim phim.', 'success', 1800);
            } catch (err) {
                console.warn('Lỗi ghim phim:', err);
                UI.toast(err.message || 'Không cập nhật được phim ghim. Vui lòng thử lại.', 'error');
            } finally {
                if (btn) btn.disabled = false;
                updateActionButtons();
            }
            return;
        }

        if (event.target.closest('#btnNote') || event.target.closest('#noteCardEdit')) {
            openNotes();
            return;
        }

        if (event.target.closest('#descToggle')) {
            const descEl = document.getElementById('detailDesc');
            const toggle = document.getElementById('descToggle');
            if (descEl && toggle) {
                const expanded = descEl.classList.toggle('is-expanded');
                toggle.textContent = expanded ? 'Thu gọn' : 'Xem thêm';
            }
        }
    });

    /* ------------------------------- Store sync ---------------------------- */

    document.addEventListener('store:change', (event) => {
        if (!movie) return;
        updateActionButtons();
        updateNoteCard();
        updatePlayButton();
        const detail = event.detail || {};
        if (detail.reason !== 'history') {
            const h = Store.getHistoryForMovie(movie.slug);
            const list = servers();
            if (h && !manualServerChoice && !playerOpen && !activeEpisode && list.length) {
                const sidx = Number(h.serverIndex);
                if (Number.isFinite(sidx) && list[sidx] && sidx !== selectedServerIndex) {
                    const focusedInEpisodes = episodesSection.contains(document.activeElement) || (window.Nav && Nav.current && episodesSection.contains(Nav.current));
                    if (!focusedInEpisodes) {
                        selectedServerIndex = sidx;
                        renderServerTabs();
                        renderEpisodeGrid();
                    }
                }
            }
        }
        updateEpisodeHighlights();
    });

    /* -------------------------------- Related ------------------------------ */

    async function loadRelated() {
        if (!movie) return;
        try {
            const catSlug = (movie.categorySlugs && movie.categorySlugs[0]) || '';
            let items = [];
            if (catSlug) {
                try {
                    const res = await API.getCategory(catSlug, 1);
                    items = (res.items || []).filter((m) => m.slug !== movie.slug).slice(0, 10);
                } catch (err) { /* thử fallback bên dưới */ }
            }
            if (!items.length) {
                try {
                    const res = await API.getNew(1);
                    items = (res.items || []).filter((m) => m.slug !== movie.slug).slice(0, 10);
                } catch (err) { /* bỏ qua */ }
            }
            if (!items.length) {
                relatedSection.hidden = true;
                return;
            }
            relatedTitle.textContent = catSlug && window.SLUG_TO_CATEGORY[catSlug]
                ? `Phim liên quan • ${window.SLUG_TO_CATEGORY[catSlug]}`
                : 'Phim liên quan';
            relatedTrack.innerHTML = items.map((m) => Card.posterCard(m, {})).join('');
            relatedSection.hidden = false;
        } catch (err) {
            console.warn('Không tải được phim liên quan:', err);
            relatedSection.hidden = true;
        }
    }

    /* ---------------------------------- Init -------------------------------- */

    function renderLoadError(message) {
        detailRoot.innerHTML = `<div style="padding: 1.5rem 0">${Card.errorState(message, 'data-retry-detail')}</div>`;
        detailRoot.querySelector('[data-retry-detail]')?.addEventListener('click', loadMovie);
        if (window.Nav) {
            const retry = detailRoot.querySelector('[data-retry-detail]');
            if (retry) Nav.focus(retry, { scroll: false });
        }
    }

    function renderMissingSlug() {
        detailRoot.innerHTML = `<div style="padding: 1.5rem 0">${Card.emptyState({
            icon: 'film',
            title: 'Không tìm thấy phim',
            message: 'Đường dẫn không có mã phim. Hãy quay lại trang chủ hoặc Khám phá để chọn phim.',
            actionHref: 'index.html',
            actionLabel: 'Về trang chủ'
        })}</div>`;
    }

    async function loadMovie() {
        if (!slug) {
            renderMissingSlug();
            return;
        }
        detailRoot.innerHTML = `
            <div class="movie-hero">
                <div class="detail-poster skeleton"></div>
                <div class="detail-info">
                    <div class="skeleton skeleton-line" style="width: 20%"></div>
                    <div class="skeleton skeleton-title" style="width: 65%"></div>
                    <div class="skeleton skeleton-line" style="width: 35%"></div>
                    <div class="skeleton skeleton-line" style="width: 90%"></div>
                    <div class="skeleton skeleton-line" style="width: 60%"></div>
                </div>
            </div>`;
        try {
            movie = await API.getDetail(slug);
        } catch (err) {
            console.warn('Không tải được chi tiết phim:', err);
            renderLoadError(err.message || 'Không tải được thông tin phim.');
            return;
        }
        if (!movie) {
            renderLoadError('Không tìm thấy phim.');
            return;
        }
        document.title = `${movie.name || 'Phim'} - CinePhim TV`;

        const initial = findInitialTarget();
        selectedServerIndex = initial ? initial.serverIndex : 0;

        renderDetail();
        renderEpisodes();
        updateActionButtons();
        updateNoteCard();
        updatePlayButton();
        updateEpisodeHighlights();
        loadRelated();

        if (autoPlay) {
            if (initial) {
                playEpisode(initial.serverIndex, initial.episodeIndex, {
                    returnFocus: document.getElementById('btnPlay') || undefined
                });
            } else {
                UI.toast('Phim này chưa có tập phim để phát.', 'info');
                const btn = document.getElementById('btnPlay');
                if (window.Nav && btn) Nav.focus(btn, { scroll: false });
            }
        } else if (window.Nav) {
            const playBtn = document.getElementById('btnPlay');
            if (playBtn && !playBtn.disabled) Nav.focus(playBtn, { scroll: false });
            else {
                const favBtn = document.getElementById('btnFavorite');
                if (favBtn) Nav.focus(favBtn, { scroll: false });
            }
        }
    }

    if (!slug) {
        renderMissingSlug();
    } else {
        loadMovie();
    }
})();
