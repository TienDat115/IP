/* CinePhim TV - API configuration, data normalization and common helpers */
(function () {
    'use strict';

    const SOURCE_KEY_STORAGE = 'cine_tv_movieSource';
    const CURRENT_YEAR = 2026;

    const NGONC_CATEGORIES = [
        { slug: 'hanh-dong', name: 'Hành Động' },
        { slug: 'phieu-luu', name: 'Phiêu Lưu' },
        { slug: 'hoat-hinh', name: 'Hoạt Hình' },
        { slug: 'phim-hai', name: 'Hài' },
        { slug: 'hinh-su', name: 'Hình Sự' },
        { slug: 'tai-lieu', name: 'Tài Liệu' },
        { slug: 'chinh-kich', name: 'Chính Kịch' },
        { slug: 'gia-dinh', name: 'Gia Đình' },
        { slug: 'gia-tuong', name: 'Giả Tưởng' },
        { slug: 'lich-su', name: 'Lịch Sử' },
        { slug: 'kinh-di', name: 'Kinh Dị' },
        { slug: 'phim-nhac', name: 'Nhạc' },
        { slug: 'bi-an', name: 'Bí Ẩn' },
        { slug: 'lang-man', name: 'Lãng Mạn' },
        { slug: 'khoa-hoc-vien-tuong', name: 'Khoa Học Viễn Tưởng' },
        { slug: 'gay-can', name: 'Gây Cấn' },
        { slug: 'chien-tranh', name: 'Chiến Tranh' },
        { slug: 'tam-ly', name: 'Tâm Lý' },
        { slug: 'tinh-cam', name: 'Tình Cảm' },
        { slug: 'co-trang', name: 'Cổ Trang' },
        { slug: 'mien-tay', name: 'Miền Tây' },
        { slug: 'phim-18', name: 'Phim 18+' }
    ];

    const NGUONC_COUNTRIES = [
        { slug: 'au-my', name: 'Âu Mỹ' },
        { slug: 'anh', name: 'Anh' },
        { slug: 'trung-quoc', name: 'Trung Quốc' },
        { slug: 'indonesia', name: 'Indonesia' },
        { slug: 'viet-nam', name: 'Việt Nam' },
        { slug: 'phap', name: 'Pháp' },
        { slug: 'hong-kong', name: 'Hồng Kông' },
        { slug: 'han-quoc', name: 'Hàn Quốc' },
        { slug: 'nhat-ban', name: 'Nhật Bản' },
        { slug: 'thai-lan', name: 'Thái Lan' },
        { slug: 'dai-loan', name: 'Đài Loan' },
        { slug: 'nga', name: 'Nga' },
        { slug: 'ha-lan', name: 'Hà Lan' },
        { slug: 'philippines', name: 'Philippines' },
        { slug: 'an-do', name: 'Ấn Độ' },
        { slug: 'quoc-gia-khac', name: 'Quốc gia khác' }
    ];

    const NGONC_YEARS = (() => {
        const years = [];
        for (let y = CURRENT_YEAR; y >= 1990; y--) years.push({ slug: String(y), name: String(y) });
        return years;
    })();

    const FALLBACK_SOURCES = {
        nguonc: {
            name: 'NguonC',
            base: 'https://phim.nguonc.com/api',
            image_cdn: '',
            image_field: 'thumb_url',
            endpoints: {
                new: '/films/phim-moi-cap-nhat',
                search: '/films/search',
                detail: '/film',
                category: '/categories',
                country: '/countries'
            }
        },
        kkphim: {
            name: 'KKPhim',
            base: 'https://phimapi.com',
            image_cdn: 'https://phimimg.com',
            image_field: 'poster_url',
            endpoints: {
                new: '/danh-sach/phim-moi-cap-nhat',
                search: '/v1/api/tim-kiem',
                detail: '/phim',
                category: '/the-loai',
                country: '/quoc-gia'
            }
        },
        vsmov: {
            name: 'VSMOV',
            base: 'https://vsmov.com/api',
            image_cdn: '',
            image_field: 'thumb_url',
            endpoints: {
                new: '/danh-sach/phim-moi-cap-nhat',
                search: '/tim-kiem',
                detail: '/phim',
                category: '/the-loai',
                country: '/quoc-gia'
            }
        }
    };

    function safeGetStorage(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }

    function safeSetStorage(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ }
    }

    const cache = new Map();
    const inFlight = new Map();
    const API_CACHE_TTL = 2 * 60 * 1000;
    const REQUEST_TIMEOUT = 25000;

    async function fetchJSON(url, { ttl = API_CACHE_TTL, force = false } = {}) {
        const now = Date.now();
        const cached = cache.get(url);
        if (!force && cached && now - cached.timestamp < ttl) return cached.data;
        if (!force && inFlight.has(url)) return inFlight.get(url);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
        const request = fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
            .then((res) => {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then((data) => {
                cache.set(url, { data, timestamp: Date.now() });
                return data;
            })
            .catch((err) => {
                if (err && err.name === 'AbortError') throw new Error('Hết thời gian kết nối máy chủ phim.');
                throw err;
            })
            .finally(() => {
                clearTimeout(timer);
                inFlight.delete(url);
            });

        inFlight.set(url, request);
        return request;
    }

    const API = {
        configured: false,
        SOURCES: {},
        currentSourceKey: 'nguonc',
        currentSource: null,
        apiBase: '',
        categories: NGONC_CATEGORIES,
        countries: NGUONC_COUNTRIES,
        years: NGONC_YEARS,
        currentYear: CURRENT_YEAR,
        fetchJSON,
        ready: null
    };

    API.ready = fetchJSON('js/api-sources.json?t=' + Date.now(), { ttl: 0 })
        .then((data) => data.SOURCES || data || FALLBACK_SOURCES)
        .catch((err) => {
            console.warn('Không tải được js/api-sources.json, dùng cấu hình dự phòng:', err);
            return FALLBACK_SOURCES;
        })
        .then((sources) => {
            API.SOURCES = sources && typeof sources === 'object' ? sources : FALLBACK_SOURCES;
            let key = safeGetStorage(SOURCE_KEY_STORAGE) || 'nguonc';
            if (!API.SOURCES[key] || API.SOURCES[key].disabled) {
                key = Object.keys(API.SOURCES).find((k) => API.SOURCES[k] && !API.SOURCES[k].disabled) || 'nguonc';
            }
            API.applySource(key);
            API.configured = true;
            safeSetStorage(SOURCE_KEY_STORAGE, API.currentSourceKey);
            return API;
        });

    /* --------------------------- Source switching ---------------------------- */

    API.isSourceEnabled = function (key) {
        return !!(key && API.SOURCES[key] && !API.SOURCES[key].disabled);
    };

    API.applySource = function (key) {
        API.currentSourceKey = key;
        API.currentSource = API.SOURCES[key] || FALLBACK_SOURCES[key] || FALLBACK_SOURCES.nguonc;
        API.apiBase = API.currentSource.base || FALLBACK_SOURCES.nguonc.base;
        return API.currentSource;
    };

    // Chỉ lưu + áp dụng nguồn, không điều hướng (trang gọi tự điều hướng tiếp sau khi đổi nguồn).
    API.rememberSource = function (key) {
        if (!API.isSourceEnabled(key)) return false;
        safeSetStorage(SOURCE_KEY_STORAGE, key);
        API.applySource(key);
        return true;
    };

    API.setSource = function (key) {
        if (!API.rememberSource(key)) return false;
        if (/(^|\/)(index\.html)?$/.test(window.location.pathname)) {
            window.location.reload();
        } else {
            window.location.href = 'index.html';
        }
        return true;
    };

    function sourceEndpoint(name, fallbackPath) {
        const endpoints = API.currentSource && API.currentSource.endpoints;
        return (endpoints && endpoints[name]) || fallbackPath;
    }

    /* ----------------------------- Text helpers ----------------------------- */

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function stripHtml(value) {
        if (!value) return '';
        return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function normalizeKey(value) {
        return String(value || '').normalize('NFC').toLowerCase().trim();
    }

    function removeDiacritics(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D');
    }

    function slugify(value) {
        return removeDiacritics(value)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    function truncate(value, max = 140) {
        const text = String(value || '').trim();
        if (text.length <= max) return text;
        return text.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
    }

    function toMillis(value) {
        if (!value) return 0;
        if (typeof value === 'number') return value;
        if (typeof value.toDate === 'function') {
            try { return value.toDate().getTime(); } catch (e) { return 0; }
        }
        if (typeof value === 'object' && typeof value.seconds === 'number') return value.seconds * 1000;
        const time = new Date(value).getTime();
        return Number.isNaN(time) ? 0 : time;
    }

    function formatDate(value) {
        const ms = toMillis(value);
        if (!ms) return 'Không rõ';
        try {
            return new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
        } catch (e) {
            return 'Không rõ';
        }
    }

    function formatWatchTime(value) {
        const ms = toMillis(value);
        if (!ms) return '';
        const diff = Math.max(0, Date.now() - ms);
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Vừa xong';
        if (mins < 60) return mins + ' phút trước';
        const hours = Math.floor(mins / 60);
        if (hours < 24) return hours + ' giờ trước';
        const days = Math.floor(hours / 24);
        if (days < 7) return days + ' ngày trước';
        return formatDate(value);
    }

    function extractEpisodeNumber(value) {
        const match = String(value || '').match(/(\d+)/);
        return match ? match[1] : '';
    }

    function formatEpisodeInfo(currentEpisode, totalEpisodes) {
        if (!currentEpisode) return '';
        const current = String(currentEpisode);
        const lower = current.toLowerCase();
        if (lower.includes('trailer')) return 'Trailer';
        if (lower.includes('full') || lower.includes('hoàn tất') || lower.includes('completed')) {
            const nums = current.match(/(\d+)\s*\/\s*(\d+)/);
            return nums ? `${nums[1]}/${nums[2]}` : 'Full';
        }
        const cur = current.match(/(\d+)/);
        const total = String(totalEpisodes || '').match(/(\d+)/);
        if (cur && total) return `${cur[1]}/${total[1]}`;
        if (cur) return `Tập ${cur[1]}`;
        return current;
    }

    function shortEpisodeLabel(movie) {
        if (!movie) return '';
        const current = movie.current_episode || (movie.total_episodes ? `Tập ${movie.total_episodes}` : '');
        if (!current) return '';
        const lower = String(current).toLowerCase();
        if (lower.includes('full') || lower.includes('hoàn tất') || lower.includes('completed')) return 'Full';
        const formatted = formatEpisodeInfo(current, movie.total_episodes);
        return truncate(formatted || current, 14);
    }

    function fallbackImage(title = 'CinePhim') {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c2335"/><stop offset="1" stop-color="#0d111b"/></linearGradient></defs><rect width="300" height="450" fill="url(#g)"/><circle cx="150" cy="205" r="42" fill="none" stroke="#ffd875" stroke-width="6" opacity=".55"/><path d="M138 183 L176 205 L138 227 Z" fill="#ffd875" opacity=".7"/><text x="150" y="290" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="20" font-weight="600" fill="#8e98ad">${escapeHtml(title)}</text></svg>`;
        return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
    }

    window.imgFallback = function (img) {
        if (!img || img.dataset.fallbackApplied) return;
        img.dataset.fallbackApplied = '1';
        img.src = fallbackImage('CinePhim');
    };

    const NAME_TO_CATEGORY = {};
    NGONC_CATEGORIES.forEach((item) => { NAME_TO_CATEGORY[normalizeKey(item.name)] = item.slug; });
    const NAME_TO_COUNTRY = {};
    NGUONC_COUNTRIES.forEach((item) => { NAME_TO_COUNTRY[normalizeKey(item.name)] = item.slug; });
    const SLUG_TO_CATEGORY = {};
    NGONC_CATEGORIES.forEach((item) => { SLUG_TO_CATEGORY[item.slug] = item.name; });
    const SLUG_TO_COUNTRY = {};
    NGUONC_COUNTRIES.forEach((item) => { SLUG_TO_COUNTRY[item.slug] = item.name; });

    function collectGroupedEntries(category) {
        const entries = [];
        if (!category) return entries;
        const values = Array.isArray(category)
            ? category
            : (typeof category === 'object' ? Object.values(category) : []);
        values.forEach((entry) => {
            if (!entry) return;
            if (typeof entry === 'string') {
                entries.push({ group: '', name: entry, slug: '' });
                return;
            }
            if (entry.group && Array.isArray(entry.list)) {
                const group = normalizeKey(entry.group.name || '');
                entry.list.forEach((item) => {
                    if (!item) return;
                    if (typeof item === 'string') entries.push({ group, name: item, slug: '' });
                    else if (item.name) entries.push({ group, name: item.name, slug: item.slug || '' });
                });
                return;
            }
            if (Array.isArray(entry.list)) {
                const group = normalizeKey(entry.name || '');
                entry.list.forEach((item) => {
                    if (!item) return;
                    if (typeof item === 'string') entries.push({ group, name: item, slug: '' });
                    else if (item.name) entries.push({ group, name: item.name, slug: item.slug || '' });
                });
                return;
            }
            if (Array.isArray(entry)) {
                entry.forEach((item) => {
                    if (item && item.name) entries.push({ group: '', name: item.name, slug: item.slug || '' });
                });
                return;
            }
            if (entry.name) entries.push({ group: normalizeKey(entry.group?.name || ''), name: entry.name, slug: entry.slug || '' });
        });
        return entries;
    }

    function extractCategoryNames(category) {
        const entries = collectGroupedEntries(category);
        if (!entries.length) return [];
        const genre = entries.filter((e) => e.group.includes('thể loại') || e.group.includes('the loai'));
        const source = genre.length ? genre : entries.filter((e) => !e.group.includes('quốc gia') && !e.group.includes('năm') && !e.group.includes('định dạng'));
        return Array.from(new Set(source.map((e) => e.name).filter(Boolean)));
    }

    function extractCountryNames(category, countryRaw) {
        const entries = collectGroupedEntries(category).filter((e) => e.group.includes('quốc gia') || e.group.includes('quoc gia'));
        const names = entries.map((e) => e.name).filter(Boolean);
        if (names.length) return Array.from(new Set(names));
        if (!countryRaw) return [];
        const rawValues = Array.isArray(countryRaw) ? countryRaw : (typeof countryRaw === 'object' ? Object.values(countryRaw) : []);
        return Array.from(new Set(rawValues.map((c) => (typeof c === 'string' ? c : c && (c.name || c.country_name))).filter(Boolean)));
    }

    function extractCategorySlugs(category) {
        const entries = collectGroupedEntries(category).filter((e) => e.group.includes('thể loại') || e.group.includes('the loai'));
        const slugs = [];
        entries.forEach((e) => {
            const slug = e.slug || NAME_TO_CATEGORY[normalizeKey(e.name)] || slugify(e.name);
            if (slug) slugs.push(slug);
        });
        return Array.from(new Set(slugs));
    }

    function extractCountrySlugs(category, countryRaw) {
        const entries = collectGroupedEntries(category).filter((e) => e.group.includes('quốc gia') || e.group.includes('quoc gia'));
        const slugs = entries.map((e) => e.slug || NAME_TO_COUNTRY[normalizeKey(e.name)] || slugify(e.name)).filter(Boolean);
        if (slugs.length) return Array.from(new Set(slugs));
        if (countryRaw) {
            const rawValues = Array.isArray(countryRaw) ? countryRaw : (typeof countryRaw === 'object' ? Object.values(countryRaw) : []);
            rawValues.forEach((c) => {
                if (!c) return;
                const name = typeof c === 'string' ? c : (c.name || c.country_name || '');
                const slug = (typeof c === 'object' && (c.slug || c.code)) || NAME_TO_COUNTRY[normalizeKey(name)] || slugify(name);
                if (slug) slugs.push(String(slug).toLowerCase());
            });
        }
        return Array.from(new Set(slugs));
    }

    function rawMovieType(raw) {
        if (!raw) return '';
        const source = raw.tmdb || raw.tmdb_data || {};
        const type = String(source.type || raw.type || raw.movie_type || '').toLowerCase();
        if (type === 'tv' || type === 'series' || type === 'phim-bo') return 'phim-bo';
        if (type === 'movie' || type === 'single' || type === 'phim-le') return 'phim-le';
        return '';
    }

    /* --------------------------- Data normalization -------------------------- */

    function normalizeImageUrl(url, sourceKey = API.currentSourceKey) {
        if (!url) return '';
        const value = String(url);
        if (/^https?:\/\//i.test(value) || value.startsWith('data:')) return value;
        const src = API.SOURCES[sourceKey] || {};
        if (sourceKey === 'kkphim') {
            const cdn = src.image_cdn || 'https://phimimg.com';
            return value.startsWith('/') ? cdn + value : `${cdn}/${value}`;
        }
        if (sourceKey === 'ophim') {
            const cdn = src.image_cdn || 'https://img.ophim.live';
            return value.startsWith('/') ? cdn + value : `${cdn}/${value}`;
        }
        return value;
    }

    function normalizeMovie(item) {
        if (!item) return null;
        const imageField = API.currentSource?.image_field;
        const rawImage = imageField
            ? (item[imageField] || '')
            : (item.thumb_url || item.poster_url || '');
        const poster = normalizeImageUrl(rawImage);
        const thumb = poster;
        const name = item.name || item.title || '';
        const movie = {
            name,
            title: name,
            slug: item.slug || item._id || '',
            origin_name: item.origin_name || item.original_name || '',
            poster_url: poster,
            thumb_url: thumb,
            quality: item.quality || 'HD',
            language: item.language || '',
            current_episode: item.current_episode || item.episode_current || '',
            total_episodes: item.total_episodes || item.episode_total || '',
            year: String(item.year || ''),
            category: item.category || null,
            country: item.country || null,
            content: item.content || item.description || '',
            description: item.description || item.content || '',
            episode_time: item.episode_time || item.time || '',
            time: item.time || '',
            season: item.season || '',
            status: item.status || '',
            tmdb: item.tmdb || null,
            modified: item.modified || item.created || ''
        };
        movie.categoryNames = extractCategoryNames(item.category);
        movie.countryNames = extractCountryNames(item.category, item.country);
        movie.categorySlugs = extractCategorySlugs(item.category);
        movie.countrySlugs = extractCountrySlugs(item.category, item.country);
        movie.movieType = rawMovieType(item);
        return movie;
    }

    function normalizePagination(data) {
        if (!data) return { current_page: 1, total_page: 1, total_items: 0, items_per_page: 10 };
        const p = data.paginate || data.pagination || data.data?.params?.pagination || data.params?.pagination || data.meta || {};
        const totalItems = Number(p.total_items || p.totalItems || 0) || 0;
        const perPage = Number(p.items_per_page || p.itemsPerPage || p.totalItemsPerPage || 10) || 10;
        return {
            current_page: Number(p.current_page || p.currentPage || 1) || 1,
            total_page: Number(p.total_page || p.totalPages || 0) || (totalItems && perPage ? Math.ceil(totalItems / perPage) : 1),
            total_items: totalItems,
            items_per_page: perPage
        };
    }

    function extractListItems(data) {
        if (!data) return [];
        if (Array.isArray(data.items)) return data.items;
        if (data.data && Array.isArray(data.data.items)) return data.data.items;
        if (data.data && data.data.data && Array.isArray(data.data.data.items)) return data.data.data.items;
        if (Array.isArray(data.data)) return data.data;
        return [];
    }

    function isSuccess(data) {
        return !!data && (data.status === 'success' || data.status === true || data.status === 'ok' || Array.isArray(data.items));
    }

    function buildUrl(path, params) {
        const base = API.apiBase || API.currentSource?.base || FALLBACK_SOURCES.nguonc.base;
        const url = new URL(base + path);
        if (params) {
            Object.keys(params).forEach((key) => {
                const value = params[key];
                if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
            });
        }
        return url.toString();
    }

    async function whenReady() {
        if (API.ready) {
            try { await API.ready; } catch (e) { /* cấu hình dự phòng đã áp dụng */ }
        }
    }
    API.whenReady = whenReady;

    async function getList(path, page = 1, options = {}) {
        await whenReady();
        const url = buildUrl(path, { page });
        const data = await fetchJSON(url, options);
        if (!isSuccess(data)) throw new Error(data?.msg || data?.message || 'Không tải được danh sách phim.');
        const items = extractListItems(data).map(normalizeMovie).filter(Boolean);
        return { items, paginate: normalizePagination(data), raw: data };
    }

    function listPathByDim(dim, slug) {
        const value = encodeURIComponent(slug);
        const key = API.currentSourceKey;
        if (key === 'kkphim') {
            if (dim === 'category') return `/v1/api/the-loai/${value}`;
            if (dim === 'country') return `/v1/api/quoc-gia/${value}`;
            if (dim === 'year') return `/v1/api/nam/${value}`;
            if (dim === 'type') return `/danh-sach/${value}`;
            return sourceEndpoint('new', '/danh-sach/phim-moi-cap-nhat');
        }
        if (key === 'vsmov') {
            if (dim === 'category') return `${sourceEndpoint('category', '/the-loai')}/${value}`;
            if (dim === 'country') return `${sourceEndpoint('country', '/quoc-gia')}/${value}`;
            if (dim === 'year') return `/nam/${value}`;
            if (dim === 'type') return `/danh-sach/${value}`;
            return sourceEndpoint('new', '/danh-sach/phim-moi-cap-nhat');
        }
        if (dim === 'category') return `/films/the-loai/${value}`;
        if (dim === 'country') return `/films/quoc-gia/${value}`;
        if (dim === 'year') return `/films/nam-phat-hanh/${value}`;
        if (dim === 'type') return `/films/danh-sach/${value}`;
        return sourceEndpoint('new', '/films/phim-moi-cap-nhat');
    }

    API.getList = getList;
    API.getNew = async (page = 1) => { await whenReady(); return getList(sourceEndpoint('new', '/films/phim-moi-cap-nhat'), page); };
    API.getCategory = async (slug, page = 1) => { await whenReady(); return getList(listPathByDim('category', slug), page); };
    API.getCountry = async (slug, page = 1) => { await whenReady(); return getList(listPathByDim('country', slug), page); };
    API.getYear = async (slug, page = 1) => { await whenReady(); return getList(listPathByDim('year', slug), page); };
    API.getType = async (slug, page = 1) => { await whenReady(); return getList(listPathByDim('type', slug), page); };
    API.buildUrl = buildUrl;
    API.listPathByDim = listPathByDim;
    API.isSuccess = isSuccess;
    API.extractListItems = extractListItems;
    API.normalizeMovie = normalizeMovie;
    API.normalizePagination = normalizePagination;

    API.search = async (keyword, page = 1) => {
        await whenReady();
        const url = buildUrl(sourceEndpoint('search', '/films/search'), { keyword, page });
        const data = await fetchJSON(url);
        if (!isSuccess(data)) throw new Error(data?.msg || 'Không tìm được phim.');
        return {
            items: extractListItems(data).map(normalizeMovie).filter(Boolean),
            paginate: normalizePagination(data)
        };
    };

    API.getDetail = async (slug, options = {}) => {
        if (!slug) throw new Error('Thiếu mã phim.');
        await whenReady();
        const url = buildUrl(`${sourceEndpoint('detail', '/film')}/${encodeURIComponent(slug)}`);
        const data = await fetchJSON(url, options);
        if (!isSuccess(data)) throw new Error(data?.msg || 'Không tải được thông tin phim.');
        const raw = data.movie || data.item || data.data?.item || data.data?.movie || null;
        if (!raw) throw new Error('Không tìm thấy phim.');
        const movie = normalizeMovie(raw);
        movie.content = raw.content || raw.description || '';
        movie.description = raw.description || raw.content || '';
        movie.director = raw.director || '';
        movie.casts = raw.casts || '';
        movie.language = raw.language || '';
        movie.time = raw.time || raw.episode_time || '';
        movie.status = raw.status || '';
        movie.categoryNames = extractCategoryNames(raw.category);
        movie.countryNames = extractCountryNames(raw.category, raw.country);
        movie.categorySlugs = extractCategorySlugs(raw.category);
        movie.countrySlugs = extractCountrySlugs(raw.category, raw.country);
        movie.movieType = rawMovieType(raw) || movie.movieType;
        const rawEpisodes = raw.episodes || data.episodes || [];
        movie.episodes = (Array.isArray(rawEpisodes) ? rawEpisodes : []).map((server, serverIndex) => {
            const rawItems = server.items || server.server_data || server.serverData || [];
            const items = (Array.isArray(rawItems) ? rawItems : []).map((ep, index) => ({
                name: ep.name || `Tập ${index + 1}`,
                slug: ep.slug || `tap-${index + 1}`,
                embed: ep.embed || ep.link_embed || ep.m3u8 || ep.link_m3u8 || '',
                m3u8: ep.m3u8 || ep.link_m3u8 || ''
            })).filter((ep) => ep.embed || ep.m3u8);
            return {
                server_name: server.server_name || server.name || `Server ${serverIndex + 1}`,
                items
            };
        }).filter((server) => server.items.length > 0);
        return movie;
    };

    window.API = API;
    window.CineTV = {
        NGONC_CATEGORIES,
        NGUONC_COUNTRIES,
        NGONC_YEARS,
        CURRENT_YEAR
    };
    window.escapeHtml = escapeHtml;
    window.stripHtml = stripHtml;
    window.truncate = truncate;
    window.toMillis = toMillis;
    window.formatDate = formatDate;
    window.formatWatchTime = formatWatchTime;
    window.formatEpisodeInfo = formatEpisodeInfo;
    window.shortEpisodeLabel = shortEpisodeLabel;
    window.extractEpisodeNumber = extractEpisodeNumber;
    window.fallbackImage = fallbackImage;
    window.normalizeKey = normalizeKey;
    window.removeDiacritics = removeDiacritics;
    window.slugify = slugify;
    window.SLUG_TO_CATEGORY = SLUG_TO_CATEGORY;
    window.SLUG_TO_COUNTRY = SLUG_TO_COUNTRY;
})();
