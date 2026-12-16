/* CinePhim TV - Shared card/empty-state renderers */
(function () {
    'use strict';

    const esc = (value) => window.escapeHtml(value);

    function posterCard(movie, options = {}) {
        if (!movie || !movie.slug) return '';
        const slug = movie.slug;
        const name = movie.name || movie.title || movie.movieTitle || slug;
        const poster = movie.poster_url || movie.thumb_url || movie.poster || '';
        const year = movie.year || '';
        const quality = movie.quality || '';
        const ep = options.episodeLabel !== undefined
            ? options.episodeLabel
            : (window.shortEpisodeLabel ? window.shortEpisodeLabel(movie) : '');
        const title = options.title || name;
        const metaParts = [];
        if (year) metaParts.push(year);
        if (options.meta) metaParts.push(options.meta);
        else if (movie.movieType === 'phim-bo') metaParts.push('Phim bộ');
        else if (movie.movieType === 'phim-le') metaParts.push('Phim lẻ');
        const badges = [];
        if (quality) badges.push(`<span class="badge badge-quality">${esc(quality)}</span>`);
        if (ep && !options.hideEpisodeBadge) badges.push(`<span class="badge badge-ep">${esc(ep)}</span>`);
        if (options.badge) badges.push(`<span class="badge badge-accent">${esc(options.badge)}</span>`);
        const href = options.href || (`movie.html?slug=${encodeURIComponent(slug)}`);
        const extra = options.extraButtons ? `<div class="card-actions">${options.extraButtons}</div>` : '';
        return `
            <div class="card-cell${options.wide ? ' is-wide' : ''}">
                <a href="${esc(href)}" class="poster-card${options.className ? ' ' + options.className : ''}" data-slug="${esc(slug)}"${options.autofocus ? ' data-autofocus' : ''}>
                    <span class="poster-wrap">
                        <img src="${esc(poster)}" alt="${esc(name)}" loading="lazy" decoding="async" onerror="imgFallback(this)">
                        <span class="badge-row">${badges.join('')}</span>
                    </span>
                    <span class="card-title">${esc(title)}</span>
                    <span class="card-meta">${esc(metaParts.filter(Boolean).join(' • '))}</span>
                </a>
                ${extra}
            </div>`;
    }

    function skeletonCards(count = 6) {
        let out = '';
        for (let i = 0; i < count; i++) {
            out += '<div class="card-cell"><div class="poster-card skeleton-card"><span class="poster-wrap skeleton"></span><span class="skeleton skeleton-line"></span><span class="skeleton skeleton-line short"></span></div></div>';
        }
        return out;
    }

    function emptyState({ icon = 'film', title = 'Chưa có dữ liệu', message = '', actionHref = '', actionLabel = '', actionAttr = '' }) {
        const action = actionLabel
            ? (actionHref
                ? `<a href="${esc(actionHref)}" class="btn btn-primary">${UI.icon(icon)}<span>${esc(actionLabel)}</span></a>`
                : `<button type="button" class="btn btn-primary" ${actionAttr}>${UI.icon(icon)}<span>${esc(actionLabel)}</span></button>`)
            : '';
        return `
            <div class="empty-state">
                <div class="empty-icon">${UI.icon(icon)}</div>
                <h3>${esc(title)}</h3>
                ${message ? `<p>${esc(message)}</p>` : ''}
                ${action ? `<div class="empty-action">${action}</div>` : ''}
            </div>`;
    }

    function errorState(message, retryAttr = 'data-retry') {
        return `
            <div class="empty-state is-error">
                <div class="empty-icon">${UI.icon('warning')}</div>
                <h3>Không tải được dữ liệu</h3>
                <p>${esc(message || 'Vui lòng kiểm tra kết nối mạng và thử lại.')}</p>
                <div class="empty-action"><button type="button" class="btn btn-secondary" ${retryAttr}>${UI.icon('refresh')}<span>Thử lại</span></button></div>
            </div>`;
    }

    window.Card = { posterCard, skeletonCards, emptyState, errorState };
})();
