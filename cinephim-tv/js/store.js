/* CinePhim TV - Local storage + Firebase sync store */
(function () {
    'use strict';

    const KEYS = {
        favorites: 'cine_tv_favorites',
        pinnedMovies: 'cine_tv_pinnedMovies',
        watchHistory: 'cine_tv_watchHistory',
        watchTimeNotes: 'cine_tv_watchTimeNotes',
        curatedTimes: 'cine_tv_curatedTimes',
        recentSearches: 'cine_tv_recentSearches'
    };

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed === null || parsed === undefined ? fallback : parsed;
        } catch (err) {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* ignore */ }
    }

    function clone(value) {
        try { return JSON.parse(JSON.stringify(value)); } catch (err) { return value; }
    }

    function dedupeBySlug(list, timeField) {
        if (!Array.isArray(list)) return [];
        const map = new Map();
        list.forEach((item) => {
            if (!item || !item.slug) return;
            const existing = map.get(item.slug);
            if (!existing) {
                map.set(item.slug, item);
                return;
            }
            if (timeField) {
                const a = toMillis(existing[timeField]);
                const b = toMillis(item[timeField]);
                if (b > a) map.set(item.slug, Object.assign({}, existing, item));
            }
        });
        return Array.from(map.values());
    }

    function dedupeHistory(list) {
        if (!Array.isArray(list)) return [];
        const map = new Map();
        list.forEach((item) => {
            if (!item || !item.movieSlug) return;
            const existing = map.get(item.movieSlug);
            if (!existing || toMillis(item.watchedAt) > toMillis(existing.watchedAt)) {
                map.set(item.movieSlug, item);
            }
        });
        return Array.from(map.values()).sort((a, b) => toMillis(b.watchedAt) - toMillis(a.watchedAt));
    }

    function localId(prefix) {
        return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    function cleanUndefined(obj) {
        const out = {};
        Object.keys(obj).forEach((key) => {
            if (obj[key] !== undefined) out[key] = obj[key];
        });
        return out;
    }

    const local = {
        favorites: [],
        pinnedMovies: [],
        watchHistory: [],
        watchTimeNotes: [],
        curatedTimes: {},
        recentSearches: []
    };

    function loadLocal() {
        local.favorites = readJSON(KEYS.favorites, []);
        if (!Array.isArray(local.favorites)) local.favorites = [];
        local.pinnedMovies = dedupeBySlug(readJSON(KEYS.pinnedMovies, []), 'pinnedAt');
        local.watchHistory = dedupeHistory(readJSON(KEYS.watchHistory, []));
        const localNotes = readJSON(KEYS.watchTimeNotes, []);
        local.watchTimeNotes = Array.isArray(localNotes) ? localNotes.map((n) => Object.assign({}, n, { id: n.id || localId('note') })) : [];
        const times = readJSON(KEYS.curatedTimes, {});
        local.curatedTimes = times && typeof times === 'object' && !Array.isArray(times) ? times : {};
        const recent = readJSON(KEYS.recentSearches, []);
        local.recentSearches = Array.isArray(recent) ? recent.filter((x) => typeof x === 'string').slice(0, 10) : [];
    }

    const state = {
        user: null,
        authReady: false,
        firebaseAvailable: false,
        syncing: false,
        favorites: [],
        pinnedMovies: [],
        watchHistory: [],
        watchTimeNotes: [],
        curatedTimes: {},
        recentSearches: []
    };

    function applyLocalToState() {
        state.favorites = clone(local.favorites);
        state.pinnedMovies = clone(local.pinnedMovies);
        state.watchHistory = clone(local.watchHistory);
        state.watchTimeNotes = clone(local.watchTimeNotes);
        state.curatedTimes = clone(local.curatedTimes);
    }

    const listeners = new Set();

    function emit(type, extra) {
        const detail = Object.assign({ type }, extra || {});
        listeners.forEach((fn) => {
            try { fn(detail, Store); } catch (err) { console.error('Store listener error:', err); }
        });
        try {
            document.dispatchEvent(new CustomEvent('store:change', { detail }));
        } catch (err) { /* ignore */ }
    }

    function failSync(err) {
        console.warn('Firebase sync error:', err);
        let message = 'Không thể đồng bộ với Firebase.';
        if (err && err.code === 'permission-denied') message = 'Không có quyền ghi dữ liệu. Vui lòng đăng nhập lại.';
        else if (err && err.code === 'unavailable') message = 'Mất kết nối Firebase, dữ liệu sẽ chưa được đồng bộ.';
        try { document.dispatchEvent(new CustomEvent('store:error', { detail: { message, error: err } })); } catch (e) { /* ignore */ }
    }

    let db = null;
    let auth = null;
    let authSeq = 0;
    let initialized = false;

    // Resolve đúng 1 lần khi chu kỳ đồng bộ đầu tiên kết thúc (màn hình loading chờ tín hiệu này).
    let readyResolved = false;
    let resolveReady = null;
    const readyPromise = new Promise((resolve) => { resolveReady = resolve; });
    function markReady() {
        if (readyResolved) return;
        readyResolved = true;
        try { resolveReady(Store); } catch (err) { /* ignore */ }
    }

    function isLoggedIn() {
        return !!(state.user && db);
    }

    function userRef() {
        return db.collection('users').doc(state.user.uid);
    }

    async function safeCollectionGet(ref, orderField, direction) {
        try {
            if (orderField) return await ref.orderBy(orderField, direction || 'desc').get();
        } catch (err) {
            console.warn('orderBy thất bại, tải không sắp xếp:', orderField, err);
        }
        return ref.get();
    }

    async function loadCloudData(uid) {
        const base = db.collection('users').doc(uid);
        const [favSnap, pinSnap, histSnap, notesSnap, timesSnap] = await Promise.all([
            safeCollectionGet(base.collection('favorites'), 'addedAt', 'desc').catch(() => null),
            safeCollectionGet(base.collection('pinnedMovies'), 'pinnedAt', 'desc').catch(() => null),
            safeCollectionGet(base.collection('watchHistory'), 'watchedAt', 'desc').catch(() => null),
            safeCollectionGet(base.collection('watchTimeNotes'), 'updatedAt', 'desc').catch(() => null),
            base.collection('curatedTimes').get().catch(() => null)
        ]);

        const cloud = {
            favorites: [],
            pinnedMovies: [],
            watchHistory: [],
            watchTimeNotes: [],
            curatedTimes: {}
        };

        if (favSnap) {
            favSnap.forEach((doc) => cloud.favorites.push(Object.assign({ id: doc.id }, doc.data())));
            cloud.favorites.sort((a, b) => toMillis(b.addedAt) - toMillis(a.addedAt));
            cloud.favorites = dedupeBySlug(cloud.favorites, 'addedAt').sort((a, b) => toMillis(b.addedAt) - toMillis(a.addedAt));
        }
        if (pinSnap) {
            pinSnap.forEach((doc) => cloud.pinnedMovies.push(Object.assign({}, doc.data(), { slug: doc.data().slug || doc.id })));
            cloud.pinnedMovies = dedupeBySlug(cloud.pinnedMovies, 'pinnedAt').sort((a, b) => toMillis(b.pinnedAt) - toMillis(a.pinnedAt));
        }
        if (histSnap) {
            histSnap.forEach((doc) => cloud.watchHistory.push(Object.assign({ id: doc.id }, doc.data())));
            cloud.watchHistory = dedupeHistory(cloud.watchHistory);
        }
        if (notesSnap) {
            notesSnap.forEach((doc) => cloud.watchTimeNotes.push(Object.assign({ id: doc.id }, doc.data())));
            cloud.watchTimeNotes.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        }
        if (timesSnap) {
            timesSnap.forEach((doc) => {
                const data = doc.data() || {};
                if (data.url) cloud.curatedTimes[data.url] = data.time || '';
            });
        }
        return cloud;
    }

    async function handleAuthChange(user) {
        const seq = ++authSeq;
        state.authReady = true;
        if (user) {
            state.user = { uid: user.uid, email: user.email || '' };
            state.syncing = true;
            emit('auth');
            if (!db) state.syncing = false;
            if (!db) { markReady(); return; }
            try {
                const cloud = await loadCloudData(user.uid);
                if (seq !== authSeq) return;
                state.favorites = cloud.favorites;
                state.pinnedMovies = cloud.pinnedMovies;
                state.watchHistory = cloud.watchHistory;
                state.watchTimeNotes = cloud.watchTimeNotes;
                state.curatedTimes = cloud.curatedTimes;
            } catch (err) {
                if (seq !== authSeq) return;
                failSync(err);
            }
            if (seq !== authSeq) return;
            state.syncing = false;
            emit('data');
            markReady();
            return;
        }
        state.user = null;
        state.syncing = false;
        applyLocalToState();
        emit('auth');
        emit('data');
        markReady();
    }

    function initFirebase() {
        if (!window.firebase || !firebase.apps || !firebase.apps.length) {
            state.authReady = true;
            state.firebaseAvailable = false;
            markReady();
            return;
        }
        try {
            auth = firebase.auth();
            db = firebase.firestore();
            state.firebaseAvailable = true;
            // Bật cache offline để vẫn đọc được dữ liệu gần nhất khi mạng chập chờn.
            try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (err) { /* ignore */ }
            auth.onAuthStateChanged((user) => {
                handleAuthChange(user).catch((err) => {
                    console.error('Auth state error:', err);
                    state.syncing = false;
                    state.authReady = true;
                    emit('data');
                    markReady();
                });
            }, (err) => {
                console.warn('Firebase auth error:', err);
                state.authReady = true;
                state.firebaseAvailable = false;
                emit('auth');
                markReady();
            });
        } catch (err) {
            console.warn('Không khởi tạo được Firebase trên trang này:', err);
            state.authReady = true;
            state.firebaseAvailable = false;
            state.user = null;
            db = null;
            auth = null;
            markReady();
        }
    }

    /* ------------------------------ Auth errors ------------------------------ */

    function mapAuthError(error) {
        const code = error && error.code ? error.code : '';
        switch (code) {
            case 'auth/user-not-found': return 'Email này chưa được đăng ký.';
            case 'auth/wrong-password':
            case 'auth/invalid-credential': return 'Email hoặc mật khẩu không đúng.';
            case 'auth/invalid-email': return 'Email không hợp lệ.';
            case 'auth/email-already-in-use': return 'Email này đã được sử dụng.';
            case 'auth/weak-password': return 'Mật khẩu phải có ít nhất 6 ký tự.';
            case 'auth/user-disabled': return 'Tài khoản đã bị vô hiệu hóa.';
            case 'auth/too-many-requests': return 'Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
            case 'auth/network-request-failed': return 'Không kết nối được mạng. Vui lòng kiểm tra Internet.';
            case 'auth/operation-not-allowed': return 'Phương thức đăng nhập email/mật khẩu chưa được bật.';
            default: return 'Thao tác thất bại. Vui lòng thử lại.';
        }
    }

    /* ------------------------------ Public store ----------------------------- */

    const Store = {
        KEYS,
        state,
        ready: readyPromise,
        init() {
            if (initialized) return Promise.resolve(Store);
            initialized = true;
            initFirebase();
            return Promise.resolve(Store);
        },
        on(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        isLoggedIn() {
            return isLoggedIn();
        },
        getUser() {
            return state.user;
        },
        getFirestore() {
            return db;
        },
        getAuth() {
            return auth;
        },
        fieldValue() {
            return window.firebase && firebase.firestore ? firebase.firestore.FieldValue : null;
        },
        mapAuthError,

        async login(email, password) {
            if (!auth) throw new Error('Chưa kết nối được Firebase. Vui lòng kiểm tra Internet.');
            const cred = await auth.signInWithEmailAndPassword(String(email || '').trim(), String(password || ''));
            return cred.user;
        },
        async register(email, password) {
            if (!auth) throw new Error('Chưa kết nối được Firebase. Vui lòng kiểm tra Internet.');
            const cred = await auth.createUserWithEmailAndPassword(String(email || '').trim(), String(password || ''));
            return cred.user;
        },
        async logout() {
            if (!auth) return;
            await auth.signOut();
        },

        isFavorite(slug) {
            return state.favorites.some((fav) => fav.slug === slug);
        },
        isPinned(slug) {
            return state.pinnedMovies.some((pin) => pin.slug === slug);
        },

        /* ------------------------------ Favorites ----------------------------- */
        async toggleFavorite(movie) {
            if (!movie || !movie.slug) return false;
            const slug = movie.slug;
            const exists = state.favorites.some((fav) => fav.slug === slug);
            if (exists) {
                state.favorites = state.favorites.filter((fav) => fav.slug !== slug);
                emit('data', { reason: 'favorites' });
                if (isLoggedIn()) {
                    try {
                        const ref = userRef().collection('favorites');
                        const snap = await ref.where('slug', '==', slug).get();
                        const batch = db.batch();
                        snap.forEach((doc) => batch.delete(doc.ref));
                        await batch.commit();
                    } catch (err) { failSync(err); }
                } else {
                    local.favorites = clone(state.favorites);
                    writeJSON(KEYS.favorites, local.favorites);
                }
                return false;
            }
            const favorite = cleanUndefined({
                slug,
                name: movie.name || movie.title || slug,
                title: movie.title || movie.name || slug,
                poster_url: movie.poster_url || movie.thumb_url || '',
                thumb_url: movie.thumb_url || movie.poster_url || '',
                source: API.currentSourceKey || 'nguonc',
                year: movie.year || '',
                quality: movie.quality || 'HD',
                current_episode: movie.current_episode || '',
                total_episodes: movie.total_episodes || '',
                addedAt: new Date().toISOString()
            });
            state.favorites.unshift(favorite);
            emit('data', { reason: 'favorites' });
            if (isLoggedIn()) {
                try {
                    await userRef().collection('favorites').add(favorite);
                } catch (err) { failSync(err); }
            } else {
                local.favorites = clone(state.favorites);
                writeJSON(KEYS.favorites, local.favorites);
            }
            return true;
        },
        async removeFavorite(slug) {
            if (state.favorites.some((fav) => fav.slug === slug)) return Store.toggleFavorite({ slug });
            return false;
        },

        /* ------------------------------- Pinned ------------------------------- */
        async togglePinned(movie) {
            if (!movie || !movie.slug) return false;
            const slug = movie.slug;
            const exists = state.pinnedMovies.some((pin) => pin.slug === slug);
            if (exists) {
                state.pinnedMovies = state.pinnedMovies.filter((pin) => pin.slug !== slug);
                emit('data', { reason: 'pinned' });
                if (isLoggedIn()) {
                    try {
                        const ref = userRef().collection('pinnedMovies');
                        const snap = await ref.where('slug', '==', slug).get();
                        const batch = db.batch();
                        snap.forEach((doc) => batch.delete(doc.ref));
                        if (snap.empty) batch.delete(ref.doc(slug));
                        await batch.commit();
                    } catch (err) { failSync(err); }
                } else {
                    local.pinnedMovies = clone(state.pinnedMovies);
                    writeJSON(KEYS.pinnedMovies, local.pinnedMovies);
                }
                return false;
            }
            const title = movie.name || movie.title || slug;
            const pinned = cleanUndefined({
                slug,
                title,
                name: title,
                poster_url: movie.poster_url || movie.thumb_url || '',
                thumb_url: movie.thumb_url || movie.poster_url || '',
                year: movie.year || '',
                quality: movie.quality || 'HD',
                current_episode: movie.current_episode || '',
                total_episodes: movie.total_episodes || '',
                source: API.currentSourceKey || 'nguonc',
                pinnedAt: new Date().toISOString()
            });
            state.pinnedMovies.unshift(pinned);
            emit('data', { reason: 'pinned' });
            if (isLoggedIn()) {
                try {
                    // Giữ tương thích với web/mobile: mỗi phim ghim là 1 document id = slug.
                    const ref = userRef().collection('pinnedMovies').doc(slug);
                    await ref.set(pinned);
                } catch (err) { failSync(err); }
            } else {
                local.pinnedMovies = clone(state.pinnedMovies);
                writeJSON(KEYS.pinnedMovies, local.pinnedMovies);
            }
            return true;
        },
        async removePinned(slug) {
            if (state.pinnedMovies.some((pin) => pin.slug === slug)) return Store.togglePinned({ slug });
            return false;
        },

        /* ---------------------------- Watch history --------------------------- */
        async recordWatch(movie, info) {
            if (!movie || !movie.slug || !info) return null;
            const sourceKey = API.currentSourceKey || 'nguonc';
            const watchedAt = new Date().toISOString();
            const item = cleanUndefined({
                movieSlug: movie.slug,
                movieTitle: movie.name || movie.title || movie.slug,
                episodeSlug: info.episodeSlug || '',
                episodeName: info.episodeName || '',
                episodeNumber: extractEpisodeNumber(info.episodeName || info.episodeSlug || ''),
                serverIndex: Number.isFinite(info.serverIndex) ? info.serverIndex : 0,
                serverName: info.serverName || 'Server 1',
                watchedAt,
                poster_url: movie.poster_url || '',
                thumb_url: movie.thumb_url || '',
                videoUrl: info.videoUrl || '',
                source: sourceKey,
                year: movie.year || '',
                quality: movie.quality || 'HD',
                current_episode: movie.current_episode || '',
                total_episodes: movie.total_episodes || '',
                movieType: movie.movieType || ''
            });
            item[`videoUrl_${sourceKey}`] = info.videoUrl || '';
            item[`episodeSlug_${sourceKey}`] = info.episodeSlug || '';
            item[`serverIndex_${sourceKey}`] = item.serverIndex;
            item[`serverName_${sourceKey}`] = item.serverName;

            state.watchHistory = [item, ...state.watchHistory.filter((h) => h.movieSlug !== movie.slug)].slice(0, 50);
            emit('data', { reason: 'history' });

            if (isLoggedIn()) {
                try {
                    const ref = userRef().collection('watchHistory');
                    const snap = await ref.where('movieSlug', '==', movie.slug).get();
                    if (snap.empty) {
                        await ref.doc(movie.slug).set(item);
                    } else {
                        const batch = db.batch();
                        let first = true;
                        snap.forEach((doc) => {
                            if (first) {
                                batch.set(doc.ref, item, { merge: true });
                                first = false;
                            } else {
                                batch.delete(doc.ref);
                            }
                        });
                        await batch.commit();
                    }
                } catch (err) { failSync(err); }
            } else {
                local.watchHistory = clone(state.watchHistory);
                writeJSON(KEYS.watchHistory, local.watchHistory);
            }
            return item;
        },
        getHistoryForMovie(slug) {
            return state.watchHistory.find((item) => item.movieSlug === slug) || null;
        },
        // Nguồn ưu tiên của phim: nguồn đã xem gần nhất, chưa xem thì nguồn lúc ghim.
        getPreferredSource(slug) {
            const hist = state.watchHistory.find((item) => item.movieSlug === slug);
            if (hist && hist.source) return hist.source;
            const pin = state.pinnedMovies.find((item) => item.slug === slug);
            return (pin && pin.source) || '';
        },
        async removeHistory(movieSlug) {
            state.watchHistory = state.watchHistory.filter((item) => item.movieSlug !== movieSlug);
            emit('data', { reason: 'history' });
            if (isLoggedIn()) {
                try {
                    const ref = userRef().collection('watchHistory');
                    const snap = await ref.where('movieSlug', '==', movieSlug).get();
                    const batch = db.batch();
                    snap.forEach((doc) => batch.delete(doc.ref));
                    await batch.commit();
                } catch (err) { failSync(err); }
            } else {
                local.watchHistory = clone(state.watchHistory);
                writeJSON(KEYS.watchHistory, local.watchHistory);
            }
        },
        async clearHistory() {
            state.watchHistory = [];
            emit('data', { reason: 'history' });
            if (isLoggedIn()) {
                try {
                    const ref = userRef().collection('watchHistory');
                    const snap = await ref.get();
                    const batch = db.batch();
                    snap.forEach((doc) => batch.delete(doc.ref));
                    await batch.commit();
                } catch (err) { failSync(err); }
            } else {
                local.watchHistory = [];
                writeJSON(KEYS.watchHistory, local.watchHistory);
            }
        },

        /* ------------------------------- Notes -------------------------------- */
        getNoteForMovie(slug) {
            const list = state.watchTimeNotes.filter((note) => note.movieSlug === slug);
            if (!list.length) return null;
            return list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt))[0];
        },
        async saveNoteForMovie(movie, episodeNumber, note) {
            if (!movie || !movie.slug) return null;
            const movieSlug = movie.slug;
            const movieTitle = movie.name || movie.title || movieSlug;
            const episodeValue = String(episodeNumber || '').trim();
            const noteValue = String(note || '').trim();
            const hasContent = !!(episodeValue || noteValue);

            if (isLoggedIn()) {
                const notesRef = userRef().collection('watchTimeNotes');
                const existingSnap = await notesRef.where('movieSlug', '==', movieSlug).get();
                let createdAt = new Date();
                existingSnap.forEach((doc) => {
                    if (doc.data() && doc.data().createdAt) createdAt = doc.data().createdAt;
                });
                const batch = db.batch();
                existingSnap.forEach((doc) => batch.delete(doc.ref));
                let newRef = null;
                if (hasContent) {
                    newRef = notesRef.doc();
                    batch.set(newRef, {
                        movieSlug,
                        movieTitle,
                        episodeNumber: episodeValue,
                        note: noteValue,
                        createdAt,
                        updatedAt: new Date()
                    });
                }
                await batch.commit();

                state.watchTimeNotes = state.watchTimeNotes.filter((n) => n.movieSlug !== movieSlug);
                let saved = null;
                if (hasContent && newRef) {
                    saved = { id: newRef.id, movieSlug, movieTitle, episodeNumber: episodeValue, note: noteValue, createdAt, updatedAt: new Date() };
                    state.watchTimeNotes.unshift(saved);
                }
                state.watchTimeNotes.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
                emit('data', { reason: 'notes' });
                return saved;
            }

            const existing = local.watchTimeNotes.find((n) => n.movieSlug === movieSlug);
            local.watchTimeNotes = local.watchTimeNotes.filter((n) => n.movieSlug !== movieSlug);
            let saved = null;
            if (hasContent) {
                saved = {
                    id: existing ? existing.id : localId('note'),
                    movieSlug,
                    movieTitle,
                    episodeNumber: episodeValue,
                    note: noteValue,
                    createdAt: existing ? existing.createdAt : new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                };
                local.watchTimeNotes.unshift(saved);
            }
            writeJSON(KEYS.watchTimeNotes, local.watchTimeNotes);
            state.watchTimeNotes = clone(local.watchTimeNotes).sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
            emit('data', { reason: 'notes' });
            return saved;
        },
        async updateNoteById(id, { episodeNumber, note }) {
            const episodeValue = String(episodeNumber || '').trim();
            const noteValue = String(note || '').trim();
            const hasContent = !!(episodeValue || noteValue);
            const existing = state.watchTimeNotes.find((n) => n.id === id);
            if (!existing) throw new Error('Không tìm thấy ghi chú.');

            if (isLoggedIn()) {
                const ref = userRef().collection('watchTimeNotes').doc(id);
                if (!hasContent) await ref.delete();
                else await ref.update({ episodeNumber: episodeValue, note: noteValue, updatedAt: new Date() });
                state.watchTimeNotes = state.watchTimeNotes.filter((n) => n.id !== id);
                if (hasContent) {
                    state.watchTimeNotes.unshift(Object.assign({}, existing, { episodeNumber: episodeValue, note: noteValue, updatedAt: new Date() }));
                }
                state.watchTimeNotes.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
                emit('data', { reason: 'notes' });
                return;
            }

            const idx = local.watchTimeNotes.findIndex((n) => n.id === id);
            if (idx >= 0) {
                if (!hasContent) local.watchTimeNotes.splice(idx, 1);
                else local.watchTimeNotes[idx] = Object.assign({}, local.watchTimeNotes[idx], { episodeNumber: episodeValue, note: noteValue, updatedAt: new Date().toISOString() });
            }
            writeJSON(KEYS.watchTimeNotes, local.watchTimeNotes);
            state.watchTimeNotes = clone(local.watchTimeNotes).sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
            emit('data', { reason: 'notes' });
        },
        async deleteNoteById(id) {
            if (isLoggedIn()) {
                await userRef().collection('watchTimeNotes').doc(id).delete();
            } else {
                local.watchTimeNotes = local.watchTimeNotes.filter((n) => n.id !== id);
                writeJSON(KEYS.watchTimeNotes, local.watchTimeNotes);
            }
            state.watchTimeNotes = state.watchTimeNotes.filter((n) => n.id !== id);
            emit('data', { reason: 'notes' });
        },

        /* --------------------------- Curated links time ----------------------- */
        getCuratedTime(url) {
            return state.curatedTimes[url] || '';
        },
        async saveCuratedTime({ title, url, time }) {
            if (!url) return;
            const value = String(time || '').trim();
            const nextTimes = Object.assign({}, state.curatedTimes);
            if (value) {
                local.curatedTimes[url] = value;
                nextTimes[url] = value;
            } else {
                delete local.curatedTimes[url];
                delete nextTimes[url];
            }
            writeJSON(KEYS.curatedTimes, local.curatedTimes);
            state.curatedTimes = nextTimes;
            emit('data', { reason: 'curatedTimes' });
            if (isLoggedIn()) {
                try {
                    const docId = encodeURIComponent(url);
                    const ref = userRef().collection('curatedTimes').doc(docId);
                    if (!value) {
                        await ref.delete().catch(() => {});
                    } else {
                        await ref.set({
                            title: title || '',
                            url,
                            time: value,
                            savedAt: firebase.firestore.FieldValue.serverTimestamp()
                        });
                    }
                } catch (err) { failSync(err); }
            }
        },

        /* ---------------------------- Recent searches ------------------------- */
        addRecentSearch(keyword) {
            const value = String(keyword || '').trim();
            if (!value) return;
            local.recentSearches = [value, ...local.recentSearches.filter((k) => normalizeKey(k) !== normalizeKey(value))].slice(0, 10);
            writeJSON(KEYS.recentSearches, local.recentSearches);
            state.recentSearches = clone(local.recentSearches);
            emit('data', { reason: 'recentSearches' });
        },
        clearRecentSearches() {
            local.recentSearches = [];
            writeJSON(KEYS.recentSearches, local.recentSearches);
            state.recentSearches = [];
            emit('data', { reason: 'recentSearches' });
        }
    };

    loadLocal();
    applyLocalToState();
    window.Store = Store;
    // Khởi tạo Firebase ngay khi script được nạp (các script Firebase đứng trước).
    Store.init();
})();
