/* CinePhim TV - Trang chủ: hero, tiếp tục xem, đã ghim, phim mới, hàng thể loại */
(function () {
    'use strict';

    UI.initShell();

    const esc = window.escapeHtml;
    const hero = document.getElementById('hero');
    const heroContent = document.getElementById('heroContent');
    const heroDots = document.getElementById('heroDots');
    const heroBgA = document.getElementById('heroBgA');
    const heroBgB = document.getElementById('heroBgB');
    const heroSkeleton = heroContent ? heroContent.innerHTML : '';

    let heroItems = [];
    let heroIndex = 0;
    let heroTimer = null;
    let activeBg = heroBgA;
    let storeRenderTimer = null;

    window.TVPage = {
        onHomeBack: () => UI.confirmExit()
    };

    /* -------------------------------- Hero -------------------------------- */

    function heroBgUrl(movie) {
        return movie.thumb_url || movie.poster_url || '';
    }

    function isFocusInside(el) {
        return !!(window.Nav && Nav.current && el && el.contains(Nav.current));
    }

    function heroMetaHtml(movie) {
        const parts = [];
        if (movie.year) parts.push(`<span class="chip" style="pointer-events:none;cursor:default">${esc(movie.year)}</span>`);
        if (movie.quality) parts.push(`<span class="badge badge-quality">${esc(movie.quality)}</span>`);
        const ep = window.shortEpisodeLabel(movie);
        if (ep) parts.push(`<span class="badge badge-ep">${esc(ep)}</span>`);
        const cats = (movie.categoryNames || []).slice(0, 2);
        cats.forEach((name) => parts.push(`<span class="chip" style="pointer-events:none;cursor:default">${esc(name)}</span>`));
        return parts.join('');
    }

    function renderHeroContent(movie) {
        const slug = encodeURIComponent(movie.slug || '');
        const desc = window.stripHtml(movie.content || movie.description || '').slice(0, 260);
        const title = movie.name || movie.title || '';
        heroContent.innerHTML = `
            <p class="eyebrow">Phim nổi bật</p>
            <h1 class="hero-title">${esc(title)}</h1>
            <div class="hero-meta">${heroMetaHtml(movie)}</div>
            ${desc ? `<p class="hero-desc">${esc(desc)}</p>` : ''}
            <div class="hero-actions">
                <a class="btn btn-primary" data-hero-play href="movie.html?slug=${slug}&play=1">${UI.icon('play')}<span>Xem ngay</span></a>
                <a class="btn btn-secondary" data-hero-detail href="movie.html?slug=${slug}">${UI.icon('info')}<span>Chi tiết</span></a>
            </div>`;
    }

    function renderHeroDots() {
        heroDots.innerHTML = heroItems.map((movie, index) => {
            const active = index === heroIndex;
            return `<button type="button" class="hero-dot${active ? ' is-active' : ''}" data-hero-dot="${index}" role="tab" aria-selected="${active}" aria-label="Phim nổi bật ${index + 1}: ${esc(movie.name || '')}"></button>`;
        }).join('');
    }

    function showHero(index, { focusContent = false, keepDotFocus = false } = {}) {
        if (!heroItems.length) return;
        heroIndex = ((index % heroItems.length) + heroItems.length) % heroItems.length;
        const movie = heroItems[heroIndex];

        // Đổi nền với hiệu ứng mờ dần giữa 2 lớp.
        const url = heroBgUrl(movie);
        const nextBg = activeBg === heroBgA ? heroBgB : heroBgA;
        if (url) nextBg.style.backgroundImage = `url("${url.replace(/"/g, '\\"')}")`;
        nextBg.classList.add('is-active');
        activeBg.classList.remove('is-active');
        activeBg = nextBg;

        if (!isFocusInside(heroContent)) renderHeroContent(movie);
        else {
            // Không thay nội dung khi người dùng đang focus vào hero (tránh mất focus).
            heroIndex = heroIndex;
        }

        heroDots.querySelectorAll('.hero-dot').forEach((dot) => {
            const idx = Number(dot.getAttribute('data-hero-dot'));
            const active = idx === heroIndex;
            dot.classList.toggle('is-active', active);
            dot.setAttribute('aria-selected', String(active));
        });

        if (focusContent) {
            const play = heroContent.querySelector('[data-hero-play]');
            if (play && window.Nav) Nav.focus(play, { scroll: false });
        } else if (!keepDotFocus && !isFocusInside(heroDots)) {
            // giữ nguyên focus hiện tại
        }
    }

    function startHeroTimer() {
        if (heroTimer) clearInterval(heroTimer);
        if (heroItems.length < 2) return;
        heroTimer = setInterval(() => {
            if (document.hidden) return;
            if (isFocusInside(hero) || (window.UI && UI.topOverlay())) return;
            if (!isFocusInside(heroContent)) {
                showHero(heroIndex + 1);
            } else {
                // Đang focus trong hero: chỉ đổi dot/nền không đổi nội dung sẽ lệch; bỏ qua nhịp này.
            }
        }, 7000);
    }

    async function loadHero() {
        try {
            const list = await API.getNew(1);
            const top = list.items.slice(0, 5);
            if (!top.length) throw new Error('Không có phim nổi bật.');
            const details = await Promise.all(top.map((item) => API.getDetail(item.slug).catch(() => null)));
            heroItems = top.map((item, i) => {
                const detail = details[i];
                if (!detail) return item;
                return Object.assign({}, item, detail, {
                    name: item.name || detail.name,
                    poster_url: item.poster_url || detail.poster_url,
                    thumb_url: item.thumb_url || detail.thumb_url,
                    year: item.year || detail.year,
                    quality: item.quality || detail.quality,
                    current_episode: item.current_episode || detail.current_episode,
                    total_episodes: item.total_episodes || detail.total_episodes
                });
            }).filter((m) => m && m.slug);

            heroIndex = 0;
            renderHeroDots();
            showHero(0, { focusContent: false });
            const primary = heroContent.querySelector('[data-hero-play]');
            if (primary && window.Nav && !Nav.current) Nav.focus(primary, { scroll: false });
            startHeroTimer();
        } catch (err) {
            console.warn('Không tải được hero:', err);
            heroContent.innerHTML = `
                <p class="eyebrow">CinePhim TV</p>
                <h1 class="hero-title">Phim hay mỗi ngày</h1>
                <p class="hero-desc">Không tải được phim nổi bật. Hãy kiểm tra kết nối mạng, hoặc khám phá danh sách phim bên dưới.</p>
                <div class="hero-actions">
                    <a class="btn btn-primary" href="browse.html">${UI.icon('compass')}<span>Khám phá phim</span></a>
                    <a class="btn btn-secondary" href="search.html">${UI.icon('search')}<span>Tìm kiếm</span></a>
                </div>`;
            heroDots.innerHTML = '';
            if (window.Nav && !Nav.current) {
                const first = heroContent.querySelector('.btn');
                if (first) Nav.focus(first, { scroll: false });
            }
        }
    }

    if (heroDots) {
        heroDots.addEventListener('click', (event) => {
            const dot = event.target.closest('[data-hero-dot]');
            if (!dot) return;
            const idx = Number(dot.getAttribute('data-hero-dot'));
            // Nội dung hero đổi theo dot, nhưng focus đang nằm ở dots nên an toàn.
            const activeContent = !isFocusInside(heroContent);
            if (activeContent) renderHeroContent(heroItems[idx]);
            showHero(idx, { keepDotFocus: true });
            startHeroTimer();
        });
    }

    /* --------------------------- Store rows ------------------------------- */

    function rowHtml(id, title, iconName, viewAllHref, viewAllLabel) {
        return `
            <div class="row-head">
                <h2 class="row-title">${UI.icon(iconName)}<span>${esc(title)}</span></h2>
                ${viewAllHref ? `<a class="row-all" href="${viewAllHref}">${esc(viewAllLabel || 'Xem tất cả')} ${UI.icon('chevronRight')}</a>` : ''}
            </div>
            <div class="row-track" id="${id}" data-nav-row="${id}"></div>`;
    }

    function renderStoreRows() {
        const continueRow = document.getElementById('rowContinue');
        const pinnedRow = document.getElementById('rowPinned');
        if (!continueRow || !pinnedRow) return;
        const focusWasInContinue = isFocusInside(continueRow);
        const focusWasInPinned = isFocusInside(pinnedRow);

        const history = (Store.state.watchHistory || []).slice(0, 12);
        if (history.length) {
            continueRow.hidden = false;
            continueRow.innerHTML = `
                <div class="row-head">
                    <h2 class="row-title">${UI.icon('clock')}<span>Tiếp tục xem</span></h2>
                    <a class="row-all" href="library.html?tab=history">Xem tất cả ${UI.icon('chevronRight')}</a>
                </div>
                <div class="row-track" id="rowContinueTrack" data-nav-row="row-continue"></div>`;
            const track = document.getElementById('rowContinueTrack');
            track.innerHTML = history.map((item) => {
                const movie = {
                    slug: item.movieSlug,
                    name: item.movieTitle || item.movieSlug,
                    poster_url: item.poster_url || item.thumb_url || '',
                    thumb_url: item.thumb_url || item.poster_url || '',
                    year: item.year || '',
                    quality: item.quality || 'HD',
                    current_episode: item.episodeName || item.current_episode || '',
                    total_episodes: item.total_episodes || ''
                };
                return Card.posterCard(movie, {
                    href: `movie.html?slug=${encodeURIComponent(item.movieSlug)}`,
                    episodeLabel: item.episodeName || 'Tập đã xem',
                    meta: window.formatWatchTime(item.watchedAt)
                });
            }).join('');
        } else {
            continueRow.hidden = true;
            continueRow.innerHTML = '';
        }

        const pinned = (Store.state.pinnedMovies || []).slice(0, 16);
        if (pinned.length) {
            pinnedRow.hidden = false;
            pinnedRow.innerHTML = `
                <div class="row-head">
                    <h2 class="row-title">${UI.icon('pin')}<span>Phim đã ghim</span></h2>
                    <a class="row-all" href="library.html?tab=pinned">Xem tất cả ${UI.icon('chevronRight')}</a>
                </div>
                <div class="row-track" id="rowPinnedTrack" data-nav-row="row-pinned"></div>`;
            const track = document.getElementById('rowPinnedTrack');
            track.innerHTML = pinned.map((item) => {
                const movie = Object.assign({}, item, { name: item.name || item.title || item.slug });
                return Card.posterCard(movie, {});
            }).join('');
        } else {
            pinnedRow.hidden = true;
            pinnedRow.innerHTML = '';
        }

        // Hàng vừa dựng lại toàn bộ: bỏ bộ nhớ cột cũ của Nav để không trỏ tới phần tử đã bị thay.
        if (window.Nav && typeof Nav.refreshMemory === 'function') Nav.refreshMemory();

        if ((focusWasInContinue || focusWasInPinned) && window.Nav && (!Nav.current || !Nav.current.isConnected)) {
            Nav.ensureFocus();
        }
    }

    document.addEventListener('store:change', () => {
        if (storeRenderTimer) clearTimeout(storeRenderTimer);
        storeRenderTimer = setTimeout(renderStoreRows, 60);
    });

    // Phim đã xem/đã ghim ở nguồn khác: hỏi chuyển nguồn trước khi mở (chỉ ở 2 hàng này).
    ['rowContinue', 'rowPinned'].forEach((id) => {
        const section = document.getElementById(id);
        if (section) section.addEventListener('click', (event) => { UI.interceptSourceMismatch(event); }, true);
    });

    /* ---------------------------- New movies ------------------------------ */

    async function loadNewRow() {
        const track = document.getElementById('rowNewTrack');
        const titleEl = document.getElementById('rowNewTitle');
        if (!track) return;
        track.innerHTML = Card.skeletonCards(8).replace(/<div class="card-cell">/g, '<div class="card-cell row-track-skeleton">');
        track.style.visibility = '';
        track.classList.remove('is-error');
        try {
            const pages = [1, 2, 3];
            const results = await Promise.allSettled(pages.map((p) => API.getNew(p)));
            const seen = new Set();
            const movies = [];
            results.forEach((res) => {
                if (res.status !== 'fulfilled') return;
                (res.value.items || []).forEach((m) => {
                    if (!m || !m.slug || seen.has(m.slug)) return;
                    seen.add(m.slug);
                    movies.push(m);
                });
            });
            if (!movies.length) throw new Error('Không tải được danh sách phim mới.');
            if (titleEl) titleEl.textContent = 'Phim mới cập nhật';
            track.innerHTML = movies.map((m, i) => Card.posterCard(m, {
                badge: i < 2 ? 'Mới' : '',
                className: ''
            })).join('');
        } catch (err) {
            console.warn('Không tải được phim mới:', err);
            track.innerHTML = `<div style="flex:1 1 100%">${Card.errorState(err.message, 'data-retry="new"')}</div>`;
            track.querySelector('[data-retry="new"]')?.addEventListener('click', loadNewRow);
        }
    }

    /* --------------------------- Category rows ---------------------------- */

    const CATEGORY_ROWS = [
        { slug: 'hanh-dong', name: 'Hành Động' },
        { slug: 'tam-ly', name: 'Tâm Lý' },
        { slug: 'phim-hai', name: 'Hài' },
        { slug: 'kinh-di', name: 'Kinh Dị' },
        { slug: 'tinh-cam', name: 'Tình Cảm' },
        { slug: 'hoat-hinh', name: 'Hoạt Ảnh' },
        { slug: 'co-trang', name: 'Cổ Trang' },
        { slug: 'khoa-hoc-vien-tuong', name: 'Khoa Học Viễn Tưởng' }
    ];

    function buildCategoryRows() {
        const root = document.getElementById('categoryRows');
        if (!root) return;
        root.innerHTML = CATEGORY_ROWS.map((cat) => `
            <section class="row category-row" data-category="${esc(cat.slug)}" aria-label="${esc(cat.name)}">
                <div class="row-head">
                    <h2 class="row-title">${esc(cat.name)}</h2>
                    <a class="row-all" href="browse.html?category=${encodeURIComponent(cat.slug)}">Xem tất cả ${UI.icon('chevronRight')}</a>
                </div>
                <div class="row-track" data-nav-row="row-cat-${esc(cat.slug)}">${Card.skeletonCards(6)}</div>
            </section>`).join('');

        const loadRow = async (section) => {
            if (section.dataset.loaded === '1' || section.dataset.loading === '1') return;
            section.dataset.loading = '1';
            const slug = section.getAttribute('data-category');
            const track = section.querySelector('.row-track');
            try {
                const res = await API.getCategory(slug, 1);
                const items = (res.items || []).slice(0, 10);
                if (!items.length) {
                    section.remove();
                    return;
                }
                track.innerHTML = items.map((m) => Card.posterCard(m, {})).join('');
                section.dataset.loaded = '1';
            } catch (err) {
                console.warn('Không tải được thể loại ' + slug + ':', err);
                track.innerHTML = `<div style="flex:1 1 100%">${Card.errorState('Không tải được thể loại này.')}</div>`;
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.className = 'btn btn-secondary btn-sm';
                retry.style.margin = '0.4rem 0 0 0.2rem';
                retry.innerHTML = `${UI.icon('refresh')}<span>Thử lại</span>`;
                retry.addEventListener('click', () => {
                    section.dataset.loading = '';
                    track.innerHTML = Card.skeletonCards(6);
                    loadRow(section);
                });
                track.querySelector('.empty-action')?.appendChild(retry);
            } finally {
                section.dataset.loading = '';
            }
        };

        const sections = Array.from(root.querySelectorAll('.category-row'));
        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        observer.unobserve(entry.target);
                        loadRow(entry.target);
                    }
                });
            }, { rootMargin: '280px 0px' });
            sections.forEach((section) => observer.observe(section));
        } else {
            sections.forEach((section) => loadRow(section));
        }
    }

    /* -------------------------------- Init -------------------------------- */

    renderStoreRows();
    loadNewRow();
    buildCategoryRows();
    loadHero();

    // Nếu người dùng chưa có focus (ví dụ đang ở trạng thái loading), đảm bảo có focus sau khi dữ liệu về.
    setTimeout(() => {
        if (!window.Nav) return;
        if (!Nav.current || !Nav.current.isConnected) Nav.ensureFocus();
    }, 1200);
})();
