/* =====================================================
   0Nova Player — Main Application Controller
   Samsung Tizen Smart TV IPTV Player
   ===================================================== */
(function (global) {
    'use strict';

    var state = {
        screen: 'splash',
        prevScreen: 'home',
        setupTab: 'portal',        // portal | xc | code
        editingPlaylistId: null,
        playlist: null,
        catalog: {
            account: {},
            liveCategories: [],
            liveStreams: [],
            movieCategories: [],
            movies: [],
            seriesCategories: [],
            series: []
        },
        liveCatId: 'all',
        selectedChannel: null,
        liveVisibleList: [],
        movieCatId: 'all',
        seriesCatId: 'all',
        unlockedCats: {},
        detailItem: null,
        detailSeriesInfo: null,
        detailSeasonIdx: 0,
        playerItem: null,
        playerQueue: [],
        playerQueueIdx: -1,
        osdTimer: null,
        lastSavedTime: 0,
        pinCallback: null,
        pinMode: 'verify'          // verify | set
    };

    var ADULT_KEYWORDS = /(adult|xxx|18\+|porn|erotic|nsfw|sex|للكبار)/i;

    function $(id) { return document.getElementById(id); }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatTime(sec) {
        sec = Math.max(0, Math.floor(sec || 0));
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        if (h > 0) {
            return h + ':' + ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
        }
        return ('0' + m).slice(-2) + ':' + ('0' + s).slice(-2);
    }

    function isAdultCategory(name) {
        var settings = AppStorage.getSettings();
        if (!settings.parentalEnabled) return false;
        return ADULT_KEYWORDS.test(String(name || ''));
    }

    function applyTranslations() {
        var nodes = document.querySelectorAll('[data-i18n]');
        for (var i = 0; i < nodes.length; i++) {
            var key = nodes[i].getAttribute('data-i18n');
            nodes[i].textContent = I18n.t(key);
        }
        var phs = document.querySelectorAll('[data-i18n-ph]');
        for (var j = 0; j < phs.length; j++) {
            var pkey = phs[j].getAttribute('data-i18n-ph');
            phs[j].setAttribute('placeholder', I18n.t(pkey));
        }
        var langBtn = $('btn-setup-lang');
        if (langBtn) {
            langBtn.textContent = I18n.getLang() === 'ar' ? 'English' : 'العربية';
        }
    }

    var toastTimer = null;
    function showToast(msg, durationMs) {
        var el = $('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.remove('hidden');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            el.classList.add('hidden');
        }, durationMs || 2800);
    }

    function showLoading(show, text) {
        var el = $('loading-overlay');
        if (!el) return;
        if (show) {
            $('loading-text').textContent = text || I18n.t('loadingContent');
            el.classList.add('active');
        } else {
            el.classList.remove('active');
        }
    }

    function showScreen(name, skipFocus) {
        if (state.screen && state.screen !== name && state.screen !== 'splash' && state.screen !== 'player') {
            state.prevScreen = state.screen;
        }
        var screens = document.querySelectorAll('.screen');
        for (var i = 0; i < screens.length; i++) {
            screens[i].classList.remove('active');
        }
        var target = $('screen-' + name);
        if (target) {
            target.classList.add('active');
            state.screen = name;
        }
        if (!skipFocus) {
            setTimeout(function () {
                if (name === 'setup') {
                    var activeTab = document.querySelector('#screen-setup .tab-btn.active');
                    FocusManager.setFocus($('inp-pl-name') || activeTab, true);
                } else {
                    FocusManager.focusFirst('#screen-' + name);
                }
            }, 60);
        }
    }

    function updateClocks() {
        var now = new Date();
        var hh = ('0' + now.getHours()).slice(-2);
        var mm = ('0' + now.getMinutes()).slice(-2);
        var txt = hh + ':' + mm;
        ['home-clock', 'live-clock', 'osd-clock'].forEach(function (id) {
            var el = $(id);
            if (el) el.textContent = txt;
        });
    }

    /* ==================== SETUP / ADD PLAYLIST SCREEN ==================== */
    function renderSetupScreen(editPlaylist) {
        var device = AppStorage.getDeviceInfo();
        $('lbl-device-mac').textContent = device.mac;
        $('lbl-device-id').textContent = device.deviceId;

        var qrPayload = '0nova://pair?mac=' + encodeURIComponent(device.mac) + '&id=' + encodeURIComponent(device.deviceId);
        $('setup-qr-box').innerHTML = QRGen.toSVG(qrPayload, { margin: 2 });

        state.editingPlaylistId = editPlaylist ? editPlaylist.id : null;
        $('setup-title').textContent = editPlaylist ? I18n.t('editPlaylistTitle') : I18n.t('addPlaylistTitle');

        var hasPlaylists = AppStorage.getPlaylists().length > 0;
        $('btn-setup-back').classList.toggle('hidden', !hasPlaylists);

        if (editPlaylist) {
            setSetupTab(editPlaylist.type === 'xc' ? 'xc' : (editPlaylist.type === 'm3u' ? 'code' : 'portal'));
            $('inp-pl-name').value = editPlaylist.name || '';
            $('inp-pl-portal').value = editPlaylist.code || '';
            $('inp-pl-server').value = editPlaylist.server || '';
            $('inp-pl-code').value = editPlaylist.m3uUrl || editPlaylist.code || '';
            $('inp-pl-user').value = editPlaylist.username || '';
            $('inp-pl-pass').value = editPlaylist.password || '';
        } else {
            setSetupTab(state.setupTab || 'portal');
            $('inp-pl-name').value = '';
            $('inp-pl-portal').value = '';
            $('inp-pl-server').value = '';
            $('inp-pl-code').value = '';
            $('inp-pl-user').value = '';
            $('inp-pl-pass').value = '';
        }

        $('setup-error').classList.add('hidden');
        renderSavedPlaylists();
        showScreen('setup');
    }

    function setSetupTab(tab) {
        state.setupTab = tab;
        var btns = document.querySelectorAll('#screen-setup .tab-btn');
        for (var i = 0; i < btns.length; i++) {
            btns[i].classList.toggle('active', btns[i].getAttribute('data-tab') === tab);
        }
        $('field-portal-code').classList.toggle('hidden', tab !== 'portal');
        $('field-server-url').classList.toggle('hidden', tab !== 'xc');
        $('field-code-m3u').classList.toggle('hidden', tab !== 'code');
        $('field-username').classList.toggle('hidden', tab === 'code');
        $('field-password').classList.toggle('hidden', tab === 'code');
        $('setup-portal-hint').classList.toggle('hidden', tab !== 'portal');
        $('setup-error').classList.add('hidden');
    }

    function renderSavedPlaylists() {
        var list = AppStorage.getPlaylists();
        var wrap = $('saved-playlists-wrap');
        var box = $('saved-playlists-list');
        if (!list.length) {
            wrap.classList.add('hidden');
            return;
        }
        wrap.classList.remove('hidden');
        var activeId = AppStorage.getActivePlaylistId();
        var html = '';
        list.forEach(function (pl) {
            var isAct = pl.id === activeId;
            var badgeText = pl.type === 'demo' ? I18n.t('demoBadge') : (pl.type === 'portal' ? 'Portal Code' : (pl.type === 'xc' ? 'XC' : 'M3U'));
            var meta = pl.type === 'portal' ? ('Code: ' + (pl.code || '-')) :
                (pl.type === 'xc' ? (pl.server || '') :
                    (pl.type === 'demo' ? 'Open License Streams' : (pl.m3uUrl || '')));
            html += '<div class="pl-card">' +
                '<div class="pl-card-head">' +
                    '<span class="pl-card-name">' + escapeHtml(pl.name) + '</span>' +
                    '<span class="pl-badge ' + (isAct ? 'active' : '') + '">' + (isAct ? I18n.t('activeBadge') : escapeHtml(badgeText)) + '</span>' +
                '</div>' +
                '<div class="pl-card-meta">' + escapeHtml(meta) + '</div>' +
                '<div class="pl-card-actions">' +
                    '<button type="button" class="btn-primary focusable" data-pl-action="activate" data-pl-id="' + pl.id + '">' + I18n.t('switchTo') + '</button>' +
                    (pl.type !== 'demo' ? '<button type="button" class="btn-secondary focusable" data-pl-action="edit" data-pl-id="' + pl.id + '">' + I18n.t('edit') + '</button>' : '') +
                    '<button type="button" class="btn-danger focusable" data-pl-action="delete" data-pl-id="' + pl.id + '">' + I18n.t('delete') + '</button>' +
                '</div>' +
            '</div>';
        });
        box.innerHTML = html;

        var actionBtns = box.querySelectorAll('[data-pl-action]');
        for (var i = 0; i < actionBtns.length; i++) {
            actionBtns[i].addEventListener('click', onSavedPlaylistAction);
        }
    }

    function onSavedPlaylistAction(e) {
        var btn = e.currentTarget;
        var action = btn.getAttribute('data-pl-action');
        var id = btn.getAttribute('data-pl-id');
        var list = AppStorage.getPlaylists();
        var pl = null;
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) { pl = list[i]; break; }
        }
        if (!pl) return;

        if (action === 'activate') {
            loadAndOpenPlaylist(pl, false);
        } else if (action === 'edit') {
            renderSetupScreen(pl);
        } else if (action === 'delete') {
            AppStorage.deletePlaylist(id);
            renderSavedPlaylists();
            var hasMore = AppStorage.getPlaylists().length > 0;
            $('btn-setup-back').classList.toggle('hidden', !hasMore);
            showToast(I18n.t('delete') + ' ✓');
        }
    }

    function showSetupError(msg) {
        var el = $('setup-error');
        el.textContent = msg;
        el.classList.remove('hidden');
    }

    function handleSavePlaylist(e) {
        e.preventDefault();
        $('setup-error').classList.add('hidden');
        var name = $('inp-pl-name').value.trim();
        var tab = state.setupTab;

        if (tab === 'portal') {
            var code = $('inp-pl-portal').value.trim();
            var user = $('inp-pl-user').value.trim();
            var pass = $('inp-pl-pass').value.trim();
            if (!name || !code || !user || !pass) {
                showSetupError(I18n.t('fillRequired'));
                return;
            }
            showLoading(true, I18n.t('connecting'));
            PortalResolver.resolve(code).then(function (resolved) {
                var pl = {
                    id: state.editingPlaylistId || undefined,
                    name: name,
                    type: 'portal',
                    code: code,
                    server: resolved.server,
                    username: user,
                    password: pass
                };
                pl = AppStorage.savePlaylist(pl);
                showLoading(false);
                showToast(I18n.t('playlistSaved'));
                loadAndOpenPlaylist(pl, true);
            }).catch(function () {
                showLoading(false);
                showSetupError(I18n.t('portalNotFound', { code: code }));
            });
            return;
        }

        if (tab === 'xc') {
            var server = PortalResolver.normalizeUrl($('inp-pl-server').value.trim());
            var xUser = $('inp-pl-user').value.trim();
            var xPass = $('inp-pl-pass').value.trim();
            if (!name || !server || !xUser || !xPass) {
                showSetupError(I18n.t('fillRequired'));
                return;
            }
            var xcPl = AppStorage.savePlaylist({
                id: state.editingPlaylistId || undefined,
                name: name,
                type: 'xc',
                server: server,
                username: xUser,
                password: xPass
            });
            showToast(I18n.t('playlistSaved'));
            loadAndOpenPlaylist(xcPl, true);
            return;
        }

        // Code / M3U tab
        var raw = $('inp-pl-code').value.trim();
        if (!name || !raw) {
            showSetupError(I18n.t('fillRequired'));
            return;
        }
        showLoading(true, I18n.t('connecting'));
        PortalResolver.resolve(raw).then(function (resolved) {
            var plObj = {
                id: state.editingPlaylistId || undefined,
                name: name,
                type: resolved.username ? 'xc' : 'm3u',
                code: raw,
                server: resolved.server || '',
                m3uUrl: resolved.m3uUrl || raw,
                username: resolved.username || '',
                password: resolved.password || ''
            };
            plObj = AppStorage.savePlaylist(plObj);
            showLoading(false);
            loadAndOpenPlaylist(plObj, true);
        }).catch(function () {
            showLoading(false);
            showSetupError(I18n.t('portalNotFound', { code: raw }));
        });
    }

    function launchDemo() {
        var existing = AppStorage.getPlaylists().filter(function (p) { return p.id === 'demo_0nova'; });
        var demoPl = existing.length ? existing[0] : AppStorage.savePlaylist(DemoData.getPlaylistObject());
        loadAndOpenPlaylist(demoPl, true);
    }

    function loadAndOpenPlaylist(playlist, forceRefresh) {
        showLoading(true, I18n.t('loadingContent'));
        IptvApi.loadPlaylist(playlist, forceRefresh).then(function (catalog) {
            state.playlist = playlist;
            state.catalog = catalog;
            state.liveCatId = 'all';
            state.movieCatId = 'all';
            state.seriesCatId = 'all';
            AppStorage.setActivePlaylistId(playlist.id);
            showLoading(false);
            renderHome();
            showScreen('home');
        }).catch(function (err) {
            showLoading(false);
            showToast((err && err.message) ? err.message : 'Error loading playlist', 4000);
            if (state.screen !== 'setup') renderSetupScreen();
        });
    }

    /* ==================== HOME DASHBOARD ==================== */
    function renderHome() {
        if (!state.playlist) {
            renderSetupScreen();
            return;
        }
        $('home-active-playlist').textContent = state.playlist.name;
        $('home-count-live').textContent = I18n.t('channelsCount', { n: state.catalog.liveStreams.length });
        $('home-count-movies').textContent = I18n.t('moviesCount', { n: state.catalog.movies.length });
        $('home-count-series').textContent = I18n.t('seriesCount', { n: state.catalog.series.length });
        $('home-count-favs').textContent = AppStorage.getFavorites(state.playlist.id).length;

        var acc = state.catalog.account || {};
        var statusLabel = state.playlist.type === 'demo' ? I18n.t('statusDemo') :
            (state.playlist.type === 'm3u' ? I18n.t('statusM3u') : (acc.status || I18n.t('statusActive')));
        $('home-account-status').textContent = statusLabel;

        var expText = '';
        if (acc.expDate) {
            var d = new Date(acc.expDate);
            expText = I18n.t('expiresLabel') + ' ' + d.toLocaleDateString();
        } else if (state.playlist.type === 'xc' || state.playlist.type === 'portal') {
            expText = I18n.t('expiresLabel') + ' ' + I18n.t('unlimited');
        }
        $('home-account-expiry').textContent = expText;

        var settings = AppStorage.getSettings();
        $('home-parental-badge').textContent = settings.parentalEnabled ? ('🔒 ' + I18n.t('parentalLocked')) : '';

        // Continue Watching rail
        var history = AppStorage.getHistory(state.playlist.id);
        var recWrap = $('home-recent-section');
        var recRail = $('home-recent-rail');
        if (!history.length) {
            recWrap.classList.add('hidden');
        } else {
            recWrap.classList.remove('hidden');
            var html = '';
            history.slice(0, 12).forEach(function (item, idx) {
                html += '<button type="button" class="recent-card focusable" data-hist-idx="' + idx + '">' +
                    (item.image ? '<img src="' + escapeHtml(item.image) + '" onerror="this.style.display=\'none\'" alt=""/>' : '<img src="assets/icon-117.png" alt=""/>') +
                    '<div class="recent-card-title">' + escapeHtml(item.name) + '</div>' +
                '</button>';
            });
            recRail.innerHTML = html;
            var rBtns = recRail.querySelectorAll('.recent-card');
            for (var i = 0; i < rBtns.length; i++) {
                rBtns[i].addEventListener('click', function (ev) {
                    var idx = Number(ev.currentTarget.getAttribute('data-hist-idx'));
                    var h = history[idx];
                    if (!h) return;
                    if (h.type === 'live') {
                        openPlayer(h, [h], 0);
                    } else if (h.type === 'movie') {
                        openDetail(h);
                    } else if (h.url) {
                        openPlayer(h, [h], 0);
                    }
                });
            }
        }
    }

    /* ==================== LIVE TV ==================== */
    function openLiveTV() {
        renderLiveCategories();
        renderLiveChannels();
        showScreen('live');
    }

    function renderLiveCategories() {
        var box = $('live-categories');
        var favs = AppStorage.getFavorites(state.playlist.id).filter(function (f) { return f.type === 'live'; });
        var html = '<button type="button" class="cat-item focusable ' + (state.liveCatId === 'all' ? 'active' : '') + '" data-cat="all">' +
            '<span>' + I18n.t('allCategories') + '</span><span class="cat-count">' + state.catalog.liveStreams.length + '</span></button>';
        html += '<button type="button" class="cat-item focusable ' + (state.liveCatId === 'fav' ? 'active' : '') + '" data-cat="fav">' +
            '<span>★ ' + I18n.t('favCategory') + '</span><span class="cat-count">' + favs.length + '</span></button>';

        state.catalog.liveCategories.forEach(function (c) {
            var cnt = state.catalog.liveStreams.filter(function (ch) { return ch.categoryId === c.id; }).length;
            var locked = isAdultCategory(c.name) && !state.unlockedCats['live:' + c.id];
            html += '<button type="button" class="cat-item focusable ' + (state.liveCatId === c.id ? 'active' : '') + '" data-cat="' + escapeHtml(c.id) + '" data-cat-name="' + escapeHtml(c.name) + '">' +
                '<span>' + (locked ? '🔒 ' : '') + escapeHtml(c.name) + '</span><span class="cat-count">' + cnt + '</span></button>';
        });
        box.innerHTML = html;

        var btns = box.querySelectorAll('.cat-item');
        for (var i = 0; i < btns.length; i++) {
            btns[i].addEventListener('click', function (ev) {
                var catId = ev.currentTarget.getAttribute('data-cat');
                var catName = ev.currentTarget.getAttribute('data-cat-name') || '';
                if (isAdultCategory(catName) && !state.unlockedCats['live:' + catId]) {
                    promptPin('verify', function () {
                        state.unlockedCats['live:' + catId] = true;
                        state.liveCatId = catId;
                        renderLiveCategories();
                        renderLiveChannels();
                    });
                    return;
                }
                state.liveCatId = catId;
                renderLiveCategories();
                renderLiveChannels();
            });
        }
    }

    function getFilteredLiveChannels() {
        if (state.liveCatId === 'all') {
            return state.catalog.liveStreams.filter(function (ch) {
                var cat = state.catalog.liveCategories.filter(function (c) { return c.id === ch.categoryId; })[0];
                if (cat && isAdultCategory(cat.name) && !state.unlockedCats['live:' + cat.id]) return false;
                return true;
            });
        }
        if (state.liveCatId === 'fav') {
            var favKeys = {};
            AppStorage.getFavorites(state.playlist.id).forEach(function (f) {
                if (f.type === 'live') favKeys[String(f.id)] = true;
            });
            return state.catalog.liveStreams.filter(function (ch) { return favKeys[String(ch.id)]; });
        }
        return state.catalog.liveStreams.filter(function (ch) { return ch.categoryId === state.liveCatId; });
    }

    function renderLiveChannels() {
        var box = $('live-channels');
        var list = getFilteredLiveChannels();
        state.liveVisibleList = list;
        if (!list.length) {
            box.innerHTML = '<div class="empty-state">' + I18n.t('noChannels') + '</div>';
            return;
        }
        var slice = list.slice(0, 250);
        var html = '';
        slice.forEach(function (ch, idx) {
            var isFav = AppStorage.isFavorite(state.playlist.id, 'live', ch.id);
            var isSel = state.selectedChannel && state.selectedChannel.id === ch.id;
            html += '<button type="button" class="ch-row focusable ' + (isSel ? 'active' : '') + '" data-ch-idx="' + idx + '">' +
                '<span class="ch-num">' + (ch.num || (idx + 1)) + '</span>' +
                '<img class="ch-logo" src="' + escapeHtml(ch.image || 'assets/icon-117.png') + '" onerror="this.src=\'assets/icon-117.png\'" alt=""/>' +
                '<span class="ch-name">' + escapeHtml(ch.name) + '</span>' +
                (isFav ? '<span class="fav-star">★</span>' : '') +
            '</button>';
        });
        box.innerHTML = html;

        var rows = box.querySelectorAll('.ch-row');
        for (var i = 0; i < rows.length; i++) {
            rows[i].addEventListener('click', function (ev) {
                var idx = Number(ev.currentTarget.getAttribute('data-ch-idx'));
                var ch = slice[idx];
                if (!ch) return;
                if (state.selectedChannel && state.selectedChannel.id === ch.id) {
                    openPlayer(ch, list, idx);
                } else {
                    selectLiveChannel(ch);
                }
            });
        }

        if (!state.selectedChannel && slice.length) {
            selectLiveChannel(slice[0]);
        }
    }

    function selectLiveChannel(ch) {
        state.selectedChannel = ch;
        $('live-preview-name').textContent = ch.name;
        var isFav = AppStorage.isFavorite(state.playlist.id, 'live', ch.id);
        $('btn-live-fav').textContent = isFav ? I18n.t('removeFromFav') : I18n.t('addToFav');

        var rows = document.querySelectorAll('#live-channels .ch-row');
        for (var i = 0; i < rows.length; i++) {
            rows[i].classList.remove('active');
        }
        var epgBox = $('live-epg-content');
        if (ch.demoEpg && ch.demoEpg.length) {
            renderEpgItems(epgBox, ch.demoEpg);
        } else {
            epgBox.innerHTML = '<div class="epg-item-desc">' + I18n.t('noEpg') + '</div>';
            IptvApi.getShortEpg(state.playlist, ch.streamId).then(function (items) {
                if (state.selectedChannel && state.selectedChannel.id === ch.id) {
                    renderEpgItems(epgBox, items);
                }
            });
        }
    }

    function renderEpgItems(box, items) {
        if (!items || !items.length) {
            box.innerHTML = '<div class="epg-item-desc">' + I18n.t('noEpg') + '</div>';
            return;
        }
        var html = '';
        items.slice(0, 3).forEach(function (ep, idx) {
            var tag = idx === 0 ? I18n.t('nowPlaying') : I18n.t('nextUp');
            html += '<div class="epg-item">' +
                '<div><span class="epg-item-tag">' + tag + '</span><span class="epg-item-time">' + escapeHtml(ep.start) + ' - ' + escapeHtml(ep.end) + '</span></div>' +
                '<div class="epg-item-title">' + escapeHtml(ep.title) + '</div>' +
                (ep.desc ? '<div class="epg-item-desc">' + escapeHtml(ep.desc) + '</div>' : '') +
            '</div>';
        });
        box.innerHTML = html;
    }

    /* ==================== MOVIES & SERIES ==================== */
    function openCatalog(kind) {
        var isMovies = kind === 'movies';
        renderCatalogCategories(kind);
        renderCatalogGrid(kind);
        showScreen(isMovies ? 'movies' : 'series');
    }

    function renderCatalogCategories(kind) {
        var isMovies = kind === 'movies';
        var box = $(isMovies ? 'movies-categories' : 'series-categories');
        var cats = isMovies ? state.catalog.movieCategories : state.catalog.seriesCategories;
        var items = isMovies ? state.catalog.movies : state.catalog.series;
        var activeId = isMovies ? state.movieCatId : state.seriesCatId;

        var html = '<button type="button" class="cat-item focusable ' + (activeId === 'all' ? 'active' : '') + '" data-cat="all">' +
            '<span>' + I18n.t('allCategories') + '</span><span class="cat-count">' + items.length + '</span></button>';
        cats.forEach(function (c) {
            var cnt = items.filter(function (x) { return x.categoryId === c.id; }).length;
            var locked = isAdultCategory(c.name) && !state.unlockedCats[kind + ':' + c.id];
            html += '<button type="button" class="cat-item focusable ' + (activeId === c.id ? 'active' : '') + '" data-cat="' + escapeHtml(c.id) + '" data-cat-name="' + escapeHtml(c.name) + '">' +
                '<span>' + (locked ? '🔒 ' : '') + escapeHtml(c.name) + '</span><span class="cat-count">' + cnt + '</span></button>';
        });
        box.innerHTML = html;

        var btns = box.querySelectorAll('.cat-item');
        for (var i = 0; i < btns.length; i++) {
            btns[i].addEventListener('click', function (ev) {
                var catId = ev.currentTarget.getAttribute('data-cat');
                var catName = ev.currentTarget.getAttribute('data-cat-name') || '';
                if (isAdultCategory(catName) && !state.unlockedCats[kind + ':' + catId]) {
                    promptPin('verify', function () {
                        state.unlockedCats[kind + ':' + catId] = true;
                        if (isMovies) state.movieCatId = catId; else state.seriesCatId = catId;
                        renderCatalogCategories(kind);
                        renderCatalogGrid(kind);
                    });
                    return;
                }
                if (isMovies) state.movieCatId = catId; else state.seriesCatId = catId;
                renderCatalogCategories(kind);
                renderCatalogGrid(kind);
            });
        }
    }

    function buildPosterCardHtml(item, idxAttr, idx) {
        var isFav = AppStorage.isFavorite(state.playlist.id, item.type, item.id);
        return '<button type="button" class="poster-card focusable" ' + idxAttr + '="' + idx + '">' +
            '<div class="poster-img-wrap">' +
                (item.image ? '<img src="' + escapeHtml(item.image) + '" onerror="this.style.display=\'none\'" alt=""/>' : '<div class="poster-fallback">▶</div>') +
                (item.rating ? '<span class="poster-rating">★ ' + escapeHtml(item.rating) + '</span>' : '') +
                (isFav ? '<span class="poster-fav">★</span>' : '') +
            '</div>' +
            '<div class="poster-title">' + escapeHtml(item.name) + '</div>' +
        '</button>';
    }

    function renderCatalogGrid(kind) {
        var isMovies = kind === 'movies';
        var box = $(isMovies ? 'movies-grid' : 'series-grid');
        var items = isMovies ? state.catalog.movies : state.catalog.series;
        var activeId = isMovies ? state.movieCatId : state.seriesCatId;
        var cats = isMovies ? state.catalog.movieCategories : state.catalog.seriesCategories;

        var filtered = items.filter(function (x) {
            if (activeId !== 'all') return x.categoryId === activeId;
            var cat = cats.filter(function (c) { return c.id === x.categoryId; })[0];
            if (cat && isAdultCategory(cat.name) && !state.unlockedCats[kind + ':' + cat.id]) return false;
            return true;
        });

        if (!filtered.length) {
            box.innerHTML = '<div class="empty-state">' + I18n.t(isMovies ? 'noMovies' : 'noSeries') + '</div>';
            return;
        }
        var slice = filtered.slice(0, 180);
        var html = '';
        slice.forEach(function (it, idx) {
            html += buildPosterCardHtml(it, 'data-item-idx', idx);
        });
        box.innerHTML = html;

        var cards = box.querySelectorAll('.poster-card');
        for (var i = 0; i < cards.length; i++) {
            cards[i].addEventListener('click', function (ev) {
                var idx = Number(ev.currentTarget.getAttribute('data-item-idx'));
                openDetail(slice[idx]);
            });
        }
    }

    /* ==================== DETAIL MODAL ==================== */
    function openDetail(item) {
        state.detailItem = item;
        state.detailSeriesInfo = null;
        state.detailSeasonIdx = 0;

        $('detail-poster').src = item.image || 'assets/icon.png';
        $('detail-title').textContent = item.name;
        $('detail-plot').textContent = item.plot || I18n.t('noPlot');

        var metaParts = [];
        if (item.year) metaParts.push(escapeHtml(item.year));
        if (item.rating) metaParts.push('★ ' + escapeHtml(item.rating));
        if (item.duration) metaParts.push(escapeHtml(item.duration));
        if (item.genre) metaParts.push(escapeHtml(item.genre));
        $('detail-meta').textContent = metaParts.join('  •  ');

        var isFav = AppStorage.isFavorite(state.playlist.id, item.type, item.id);
        $('btn-detail-fav').textContent = isFav ? I18n.t('removeFromFav') : I18n.t('addToFav');

        var prog = AppStorage.getProgress(state.playlist.id, item.type + ':' + item.id);
        if (item.type === 'movie') {
            $('btn-detail-play').classList.remove('hidden');
            $('btn-detail-play').textContent = prog && prog.time > 10
                ? I18n.t('resumeWatch', { t: formatTime(prog.time) })
                : I18n.t('watchNow');
            $('detail-seasons-wrap').classList.add('hidden');
            if (state.playlist.type !== 'demo' && state.playlist.type !== 'm3u') {
                IptvApi.getVodInfo(state.playlist, item.id).then(function (info) {
                    if (!info || !state.detailItem || state.detailItem.id !== item.id) return;
                    if (info.plot) $('detail-plot').textContent = info.plot;
                    var m = [];
                    if (info.releasedate) m.push(info.releasedate);
                    if (info.rating) m.push('★ ' + info.rating);
                    if (info.duration) m.push(info.duration);
                    if (info.genre) m.push(info.genre);
                    if (m.length) $('detail-meta').textContent = m.join('  •  ');
                });
            }
        } else {
            $('btn-detail-play').classList.add('hidden');
            $('detail-seasons-wrap').classList.remove('hidden');
            $('detail-seasons-tabs').innerHTML = '';
            $('detail-episodes-list').innerHTML = '<div class="ep-row">' + I18n.t('loading') + '</div>';
            IptvApi.getSeriesInfo(state.playlist, item.id).then(function (res) {
                if (!state.detailItem || state.detailItem.id !== item.id) return;
                state.detailSeriesInfo = res;
                if (res && res.info && res.info.plot) $('detail-plot').textContent = res.info.plot;
                renderSeasons();
            });
        }

        $('modal-detail').classList.add('active');
        setTimeout(function () { FocusManager.focusFirst('#modal-detail'); }, 60);
    }

    function renderSeasons() {
        var res = state.detailSeriesInfo;
        var tabsBox = $('detail-seasons-tabs');
        var epsBox = $('detail-episodes-list');
        if (!res || !res.seasons || !res.seasons.length) {
            epsBox.innerHTML = '<div class="ep-row">' + I18n.t('noPlot') + '</div>';
            return;
        }
        var tabsHtml = '';
        res.seasons.forEach(function (s, idx) {
            tabsHtml += '<button type="button" class="tab-btn focusable ' + (idx === state.detailSeasonIdx ? 'active' : '') + '" data-season-idx="' + idx + '">' +
                I18n.t('seasonN', { n: s.seasonNum }) + '</button>';
        });
        tabsBox.innerHTML = tabsHtml;
        var tBtns = tabsBox.querySelectorAll('[data-season-idx]');
        for (var i = 0; i < tBtns.length; i++) {
            tBtns[i].addEventListener('click', function (ev) {
                state.detailSeasonIdx = Number(ev.currentTarget.getAttribute('data-season-idx'));
                renderSeasons();
            });
        }

        var season = res.seasons[state.detailSeasonIdx];
        var epsHtml = '';
        season.episodes.forEach(function (ep, idx) {
            var p = AppStorage.getProgress(state.playlist.id, 'episode:' + ep.id);
            epsHtml += '<button type="button" class="ep-row focusable" data-ep-idx="' + idx + '">' +
                '<span><strong>' + ep.episodeNum + '.</strong> ' + escapeHtml(ep.title) + '</span>' +
                '<span>' + (p && p.time > 10 ? formatTime(p.time) + ' • ' : '') + escapeHtml(ep.duration || '') + ' ▶</span>' +
            '</button>';
        });
        epsBox.innerHTML = epsHtml;

        var eBtns = epsBox.querySelectorAll('[data-ep-idx]');
        for (var j = 0; j < eBtns.length; j++) {
            eBtns[j].addEventListener('click', function (ev) {
                var idx = Number(ev.currentTarget.getAttribute('data-ep-idx'));
                var queue = season.episodes.map(function (ep) {
                    return {
                        id: ep.id,
                        type: 'episode',
                        name: state.detailItem.name + ' — S' + ep.seasonNum + 'E' + ep.episodeNum,
                        subtitle: ep.title,
                        image: ep.image || state.detailItem.image,
                        url: ep.url,
                        ext: ep.ext
                    };
                });
                $('modal-detail').classList.remove('active');
                openPlayer(queue[idx], queue, idx);
            });
        }
    }

    /* ==================== FAVORITES & SEARCH ==================== */
    function openFavorites() {
        var box = $('favorites-grid');
        var list = AppStorage.getFavorites(state.playlist.id);
        if (!list.length) {
            box.innerHTML = '<div class="empty-state">' + I18n.t('favoritesEmpty') + '</div>';
        } else {
            var html = '';
            list.forEach(function (item, idx) {
                html += buildPosterCardHtml(item, 'data-fav-idx', idx);
            });
            box.innerHTML = html;
            var cards = box.querySelectorAll('.poster-card');
            for (var i = 0; i < cards.length; i++) {
                cards[i].addEventListener('click', function (ev) {
                    var idx = Number(ev.currentTarget.getAttribute('data-fav-idx'));
                    var f = list[idx];
                    if (f.type === 'live') openPlayer(f, [f], 0);
                    else openDetail(f);
                });
            }
        }
        showScreen('favorites');
    }

    function openSearch() {
        $('inp-global-search').value = '';
        $('search-results').innerHTML = '<div class="empty-state">' + I18n.t('searchEmpty') + '</div>';
        showScreen('search');
        setTimeout(function () { FocusManager.setFocus($('inp-global-search'), true); }, 60);
    }

    function runSearch(query) {
        var q = String(query || '').trim().toLowerCase();
        var box = $('search-results');
        if (!q) {
            box.innerHTML = '<div class="empty-state">' + I18n.t('searchEmpty') + '</div>';
            return;
        }
        var results = [];
        state.catalog.liveStreams.forEach(function (x) {
            if (x.name.toLowerCase().indexOf(q) >= 0) results.push(x);
        });
        state.catalog.movies.forEach(function (x) {
            if (x.name.toLowerCase().indexOf(q) >= 0) results.push(x);
        });
        state.catalog.series.forEach(function (x) {
            if (x.name.toLowerCase().indexOf(q) >= 0) results.push(x);
        });

        if (!results.length) {
            box.innerHTML = '<div class="empty-state">' + I18n.t('searchNoResults') + '</div>';
            return;
        }
        var slice = results.slice(0, 80);
        var html = '';
        slice.forEach(function (it, idx) {
            html += buildPosterCardHtml(it, 'data-s-idx', idx);
        });
        box.innerHTML = html;
        var cards = box.querySelectorAll('.poster-card');
        for (var i = 0; i < cards.length; i++) {
            cards[i].addEventListener('click', function (ev) {
                var idx = Number(ev.currentTarget.getAttribute('data-s-idx'));
                var it = slice[idx];
                if (it.type === 'live') openPlayer(it, [it], 0);
                else openDetail(it);
            });
        }
    }

    /* ==================== FULLSCREEN PLAYER ==================== */
    function openPlayer(item, queue, idx) {
        state.playerItem = item;
        state.playerQueue = Array.isArray(queue) && queue.length ? queue : [item];
        state.playerQueueIdx = idx >= 0 ? idx : 0;
        state.lastSavedTime = 0;

        var prog = (item.type !== 'live') ? AppStorage.getProgress(state.playlist.id, item.type + ':' + item.id) : null;
        var startTime = (prog && prog.time > 10) ? prog.time : 0;

        $('osd-title').textContent = item.name;
        $('osd-subtitle').textContent = item.subtitle || '';
        $('osd-live-badge').classList.toggle('hidden', item.type !== 'live');
        $('osd-seek-wrap').classList.toggle('hidden', item.type === 'live');
        $('btn-p-rw').classList.toggle('hidden', item.type === 'live');
        $('btn-p-ff').classList.toggle('hidden', item.type === 'live');
        $('player-error-box').classList.add('hidden');
        updatePlayerFavBtn();

        AppStorage.pushHistory(state.playlist.id, item);
        showScreen('player', true);
        showOsd(true);
        PlayerEngine.play(item.url, { startTime: startTime, type: item.type });
        setTimeout(function () { FocusManager.setFocus($('btn-p-play'), true); }, 80);
    }

    function closePlayer() {
        PlayerEngine.stop();
        if (state.osdTimer) { clearTimeout(state.osdTimer); state.osdTimer = null; }
        var backTo = state.prevScreen || 'home';
        if (backTo === 'home') renderHome();
        showScreen(backTo);
    }

    function updatePlayerFavBtn() {
        if (!state.playerItem || !state.playlist) return;
        var isFav = AppStorage.isFavorite(state.playlist.id, state.playerItem.type, state.playerItem.id);
        $('btn-p-fav').style.color = isFav ? '#F59E0B' : '#FFFFFF';
    }

    function showOsd(autoHide) {
        var osd = $('player-osd');
        osd.classList.remove('hidden-osd');
        if (state.osdTimer) clearTimeout(state.osdTimer);
        if (autoHide !== false) {
            state.osdTimer = setTimeout(function () {
                if (state.screen === 'player' && !$('modal-tracks').classList.contains('active')) {
                    osd.classList.add('hidden-osd');
                }
            }, 5000);
        }
    }

    function playerStepQueue(delta) {
        if (!state.playerQueue.length) return;
        var nextIdx = state.playerQueueIdx + delta;
        if (nextIdx < 0) nextIdx = state.playerQueue.length - 1;
        if (nextIdx >= state.playerQueue.length) nextIdx = 0;
        openPlayer(state.playerQueue[nextIdx], state.playerQueue, nextIdx);
    }

    function openTracksModal() {
        var info = PlayerEngine.getTracks();
        var box = $('tracks-content');
        var html = '';
        if (!info.audio.length && !info.subs.length) {
            html = '<p class="setup-hint">' + I18n.t('playerNoTracks') + '</p>';
        } else {
            if (info.audio.length) {
                html += '<h4>' + I18n.t('playerAudio') + '</h4>';
                info.audio.forEach(function (t) {
                    html += '<button type="button" class="ep-row focusable" data-audio="' + t.index + '">' + escapeHtml(t.label) + '</button>';
                });
            }
            if (info.subs.length) {
                html += '<h4 style="margin-top:10px;">' + I18n.t('playerSubtitles') + '</h4>';
                html += '<button type="button" class="ep-row focusable" data-sub="-1">' + I18n.t('playerOff') + '</button>';
                info.subs.forEach(function (t) {
                    html += '<button type="button" class="ep-row focusable" data-sub="' + t.index + '">' + escapeHtml(t.label) + '</button>';
                });
            }
        }
        box.innerHTML = html;
        box.querySelectorAll('[data-audio]').forEach(function (b) {
            b.addEventListener('click', function () {
                PlayerEngine.setAudioTrack(Number(b.getAttribute('data-audio')));
                $('modal-tracks').classList.remove('active');
                showToast(I18n.t('playerAudio') + ' ✓');
            });
        });
        box.querySelectorAll('[data-sub]').forEach(function (b) {
            b.addEventListener('click', function () {
                PlayerEngine.setSubtitleTrack(Number(b.getAttribute('data-sub')));
                $('modal-tracks').classList.remove('active');
                showToast(I18n.t('playerSubtitles') + ' ✓');
            });
        });
        $('modal-tracks').classList.add('active');
        setTimeout(function () { FocusManager.focusFirst('#modal-tracks'); }, 60);
    }

    /* ==================== SETTINGS ==================== */
    function openSettings() {
        renderSettings();
        showScreen('settings');
    }

    function renderSettings() {
        var s = AppStorage.getSettings();
        var dev = AppStorage.getDeviceInfo();
        $('set-lang-btn').textContent = s.language === 'ar' ? I18n.t('langAr') : I18n.t('langEn');
        $('set-engine-btn').textContent = s.playerEngine === 'avplay' ? I18n.t('engineAvplay') :
            (s.playerEngine === 'html5' ? I18n.t('engineHtml5') : I18n.t('engineAuto'));
        $('set-format-btn').textContent = s.streamFormat === 'ts' ? I18n.t('formatTs') : I18n.t('formatHls');
        $('set-autorefresh-btn').textContent = s.autoRefresh ? I18n.t('on') : I18n.t('off');
        $('set-autoreconnect-btn').textContent = s.autoReconnect ? I18n.t('on') : I18n.t('off');
        $('set-parental-btn').textContent = s.parentalEnabled ? I18n.t('on') : I18n.t('off');
        $('set-portal-api').value = s.portalApiUrl || '';
        $('set-mac').textContent = dev.mac;
        $('set-device-id').textContent = dev.deviceId;
        renderPortalMappings();
    }

    function renderPortalMappings() {
        var map = AppStorage.getPortalCodes();
        var keys = Object.keys(map);
        var box = $('portal-map-list');
        if (!keys.length) {
            box.innerHTML = '<div class="setup-hint">' + I18n.t('noLocalPortals') + '</div>';
            return;
        }
        var html = '';
        keys.forEach(function (k) {
            var row = map[k];
            html += '<div class="portal-map-row">' +
                '<span class="portal-map-code">' + escapeHtml(row.code) + '</span>' +
                '<span class="portal-map-url">' + escapeHtml(row.server) + '</span>' +
                '<button type="button" class="btn-danger focusable" style="height:32px;padding:0 12px;font-size:13px;" data-del-portal="' + escapeHtml(row.code) + '">' + I18n.t('delete') + '</button>' +
            '</div>';
        });
        box.innerHTML = html;
        var btns = box.querySelectorAll('[data-del-portal]');
        for (var i = 0; i < btns.length; i++) {
            btns[i].addEventListener('click', function (ev) {
                AppStorage.deletePortalCode(ev.currentTarget.getAttribute('data-del-portal'));
                renderPortalMappings();
            });
        }
    }

    /* ==================== PIN MODAL ==================== */
    function promptPin(mode, cb) {
        state.pinMode = mode;
        state.pinCallback = cb;
        $('pin-modal-title').textContent = mode === 'set' ? I18n.t('setNewPinTitle') : I18n.t('enterPinTitle');
        $('inp-pin').value = '';
        $('pin-error').classList.add('hidden');
        $('modal-pin').classList.add('active');
        setTimeout(function () { FocusManager.setFocus($('inp-pin'), true); }, 60);
    }

    /* ==================== GLOBAL REMOTE CONTROL HANDLER ==================== */
    function handleKeyDown(e) {
        var K = TizenPlatform.KEYS;
        var code = e.keyCode;
        var activeEl = document.activeElement;
        var inInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');

        // Back / Return key
        if (code === K.BACK || (code === K.ESC && !inInput)) {
            e.preventDefault();
            if ($('modal-pin').classList.contains('active')) {
                $('modal-pin').classList.remove('active');
                return;
            }
            if ($('modal-tracks').classList.contains('active')) {
                $('modal-tracks').classList.remove('active');
                return;
            }
            if ($('modal-detail').classList.contains('active')) {
                $('modal-detail').classList.remove('active');
                return;
            }
            if (state.screen === 'player') {
                closePlayer();
                return;
            }
            if (state.screen === 'home') {
                TizenPlatform.exitApp();
                return;
            }
            if (state.screen === 'setup') {
                if (state.playlist) showScreen('home');
                return;
            }
            renderHome();
            showScreen('home');
            return;
        }

        // Player-specific hotkeys
        if (state.screen === 'player' && !$('modal-tracks').classList.contains('active')) {
            showOsd(true);
            if (code === K.PLAY_PAUSE || code === K.PLAY || code === K.PAUSE) {
                e.preventDefault();
                var playing = PlayerEngine.togglePause();
                $('btn-p-play').textContent = playing ? '❚❚' : '▶';
                return;
            }
            if (code === K.STOP) {
                e.preventDefault();
                closePlayer();
                return;
            }
            if (code === K.CH_UP) { e.preventDefault(); playerStepQueue(1); return; }
            if (code === K.CH_DOWN) { e.preventDefault(); playerStepQueue(-1); return; }
            if (code === K.FF && state.playerItem && state.playerItem.type !== 'live') { e.preventDefault(); PlayerEngine.seekBy(15); return; }
            if (code === K.RW && state.playerItem && state.playerItem.type !== 'live') { e.preventDefault(); PlayerEngine.seekBy(-15); return; }
            if (code === K.YELLOW && state.playerItem) {
                e.preventDefault();
                var added = AppStorage.toggleFavorite(state.playlist.id, state.playerItem);
                updatePlayerFavBtn();
                showToast(added ? I18n.t('addToFav') + ' ★' : I18n.t('removeFromFav'));
                return;
            }
        }

        // Yellow key in Live TV toggles favorite
        if (code === K.YELLOW && state.screen === 'live' && state.selectedChannel) {
            e.preventDefault();
            var favAdded = AppStorage.toggleFavorite(state.playlist.id, state.selectedChannel);
            showToast(favAdded ? I18n.t('addToFav') + ' ★' : I18n.t('removeFromFav'));
            renderLiveChannels();
            selectLiveChannel(state.selectedChannel);
            return;
        }

        // Directional D-pad navigation
        if (code === K.LEFT || code === K.RIGHT) {
            if (inInput) return; // let caret move inside text inputs
            e.preventDefault();
            FocusManager.move(code === K.LEFT ? 'left' : 'right');
            return;
        }
        if (code === K.UP || code === K.DOWN) {
            e.preventDefault();
            FocusManager.move(code === K.UP ? 'up' : 'down');
            return;
        }
        if (code === K.ENTER) {
            if (inInput && activeEl.form) return; // allow native form submit inside form inputs
            if (inInput && activeEl.id === 'inp-pin') {
                $('btn-pin-ok').click();
                return;
            }
            e.preventDefault();
            FocusManager.activate();
        }
    }

    /* ==================== EVENT BINDING ==================== */
    function bindEvents() {
        document.addEventListener('keydown', handleKeyDown);
        FocusManager.bindHover();

        // Setup screen
        document.querySelectorAll('#screen-setup .tab-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                setSetupTab(btn.getAttribute('data-tab'));
            });
        });
        $('playlist-form').addEventListener('submit', handleSavePlaylist);
        $('btn-try-demo').addEventListener('click', launchDemo);
        $('btn-setup-settings').addEventListener('click', openSettings);
        $('btn-setup-back').addEventListener('click', function () {
            if (state.playlist) showScreen('home');
        });
        $('btn-setup-lang').addEventListener('click', function () {
            var next = I18n.getLang() === 'ar' ? 'en' : 'ar';
            AppStorage.saveSettings({ language: next });
            I18n.setLang(next);
            applyTranslations();
            renderSavedPlaylists();
        });

        // Home
        document.querySelectorAll('#screen-home [data-nav]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var nav = btn.getAttribute('data-nav');
                if (nav === 'live') openLiveTV();
                else if (nav === 'movies') openCatalog('movies');
                else if (nav === 'series') openCatalog('series');
                else if (nav === 'favorites') openFavorites();
                else if (nav === 'playlists') renderSetupScreen();
                else if (nav === 'settings') openSettings();
            });
        });
        $('btn-home-search').addEventListener('click', openSearch);
        $('btn-home-settings').addEventListener('click', openSettings);
        $('btn-home-refresh').addEventListener('click', function () {
            if (state.playlist) loadAndOpenPlaylist(state.playlist, true);
        });

        // Live TV
        $('btn-live-back').addEventListener('click', function () { renderHome(); showScreen('home'); });
        $('btn-live-search').addEventListener('click', openSearch);
        $('btn-live-fullscreen').addEventListener('click', function () {
            if (!state.selectedChannel) return;
            var idx = state.liveVisibleList.indexOf(state.selectedChannel);
            openPlayer(state.selectedChannel, state.liveVisibleList, idx);
        });
        $('btn-live-fav').addEventListener('click', function () {
            if (!state.selectedChannel) return;
            var added = AppStorage.toggleFavorite(state.playlist.id, state.selectedChannel);
            showToast(added ? I18n.t('addToFav') + ' ★' : I18n.t('removeFromFav'));
            renderLiveChannels();
            selectLiveChannel(state.selectedChannel);
        });

        // Movies & Series
        $('btn-movies-back').addEventListener('click', function () { renderHome(); showScreen('home'); });
        $('btn-movies-search').addEventListener('click', openSearch);
        $('btn-series-back').addEventListener('click', function () { renderHome(); showScreen('home'); });
        $('btn-series-search').addEventListener('click', openSearch);

        // Favorites
        $('btn-fav-back').addEventListener('click', function () { renderHome(); showScreen('home'); });
        $('btn-fav-clear-history').addEventListener('click', function () {
            if (state.playlist) AppStorage.clearHistory(state.playlist.id);
            showToast(I18n.t('clearHistory') + ' ✓');
        });

        // Search
        $('btn-search-back').addEventListener('click', function () { renderHome(); showScreen('home'); });
        $('inp-global-search').addEventListener('input', function (e) { runSearch(e.target.value); });

        // Detail modal
        $('btn-detail-close').addEventListener('click', function () { $('modal-detail').classList.remove('active'); });
        $('btn-detail-play').addEventListener('click', function () {
            if (!state.detailItem) return;
            $('modal-detail').classList.remove('active');
            openPlayer(state.detailItem, [state.detailItem], 0);
        });
        $('btn-detail-fav').addEventListener('click', function () {
            if (!state.detailItem) return;
            var added = AppStorage.toggleFavorite(state.playlist.id, state.detailItem);
            $('btn-detail-fav').textContent = added ? I18n.t('removeFromFav') : I18n.t('addToFav');
            showToast(added ? I18n.t('addToFav') + ' ★' : I18n.t('removeFromFav'));
        });

        // Player OSD controls
        $('btn-p-back').addEventListener('click', closePlayer);
        $('btn-p-prev').addEventListener('click', function () { playerStepQueue(-1); });
        $('btn-p-next').addEventListener('click', function () { playerStepQueue(1); });
        $('btn-p-rw').addEventListener('click', function () { PlayerEngine.seekBy(-15); showOsd(true); });
        $('btn-p-ff').addEventListener('click', function () { PlayerEngine.seekBy(15); showOsd(true); });
        $('btn-p-play').addEventListener('click', function () {
            var p = PlayerEngine.togglePause();
            $('btn-p-play').textContent = p ? '❚❚' : '▶';
            showOsd(true);
        });
        $('btn-p-fav').addEventListener('click', function () {
            if (!state.playerItem) return;
            var added = AppStorage.toggleFavorite(state.playlist.id, state.playerItem);
            updatePlayerFavBtn();
            showToast(added ? I18n.t('addToFav') + ' ★' : I18n.t('removeFromFav'));
        });
        $('btn-p-aspect').addEventListener('click', function () {
            var mode = PlayerEngine.cycleAspect();
            showToast(I18n.t('playerAspect') + ': ' + mode.toUpperCase());
        });
        $('btn-p-tracks').addEventListener('click', openTracksModal);
        $('btn-tracks-close').addEventListener('click', function () { $('modal-tracks').classList.remove('active'); });
        $('btn-player-retry').addEventListener('click', function () {
            if (state.playerItem) {
                $('player-error-box').classList.add('hidden');
                PlayerEngine.play(state.playerItem.url, { type: state.playerItem.type });
            }
        });
        $('btn-player-close-err').addEventListener('click', closePlayer);
        $('screen-player').addEventListener('mousemove', function () { showOsd(true); });

        // Settings
        $('btn-settings-back').addEventListener('click', function () {
            if (state.playlist) { renderHome(); showScreen('home'); }
            else renderSetupScreen();
        });
        $('set-lang-btn').addEventListener('click', function () {
            var next = I18n.getLang() === 'ar' ? 'en' : 'ar';
            AppStorage.saveSettings({ language: next });
            I18n.setLang(next);
            applyTranslations();
            renderSettings();
        });
        $('set-engine-btn').addEventListener('click', function () {
            var order = ['auto', 'avplay', 'html5'];
            var cur = AppStorage.getSettings().playerEngine || 'auto';
            var next = order[(order.indexOf(cur) + 1) % order.length];
            AppStorage.saveSettings({ playerEngine: next });
            renderSettings();
        });
        $('set-format-btn').addEventListener('click', function () {
            var cur = AppStorage.getSettings().streamFormat || 'm3u8';
            var next = cur === 'm3u8' ? 'ts' : 'm3u8';
            AppStorage.saveSettings({ streamFormat: next });
            if (state.playlist) AppStorage.clearPlaylistCache(state.playlist.id);
            renderSettings();
        });
        $('set-autorefresh-btn').addEventListener('click', function () {
            AppStorage.saveSettings({ autoRefresh: !AppStorage.getSettings().autoRefresh });
            renderSettings();
        });
        $('set-autoreconnect-btn').addEventListener('click', function () {
            AppStorage.saveSettings({ autoReconnect: !AppStorage.getSettings().autoReconnect });
            renderSettings();
        });
        $('set-parental-btn').addEventListener('click', function () {
            var cur = AppStorage.getSettings().parentalEnabled;
            promptPin('verify', function () {
                AppStorage.saveSettings({ parentalEnabled: !cur });
                renderSettings();
            });
        });
        $('set-pin-btn').addEventListener('click', function () {
            promptPin('verify', function () {
                promptPin('set', function () {
                    showToast(I18n.t('pinUpdated'));
                });
            });
        });
        $('btn-save-portal-api').addEventListener('click', function () {
            var url = $('set-portal-api').value.trim();
            AppStorage.saveSettings({ portalApiUrl: url });
            showToast(I18n.t('save') + ' ✓');
        });
        $('btn-add-portal-map').addEventListener('click', function () {
            var code = $('inp-map-code').value.trim();
            var server = PortalResolver.normalizeUrl($('inp-map-server').value.trim());
            var name = $('inp-map-name').value.trim();
            if (!code || !server) {
                showToast(I18n.t('fillRequired'));
                return;
            }
            AppStorage.setPortalCode(code, server, name);
            $('inp-map-code').value = '';
            $('inp-map-server').value = '';
            $('inp-map-name').value = '';
            renderPortalMappings();
            showToast(I18n.t('save') + ' ✓');
        });
        $('btn-settings-refresh').addEventListener('click', function () {
            if (state.playlist) loadAndOpenPlaylist(state.playlist, true);
        });
        $('btn-settings-clear-cache').addEventListener('click', function () {
            AppStorage.clearAllCaches();
            showToast(I18n.t('cacheCleared'));
        });
        $('btn-settings-reset').addEventListener('click', function () {
            AppStorage.resetAll();
            state.playlist = null;
            renderSetupScreen();
        });

        // PIN modal buttons
        $('btn-pin-cancel').addEventListener('click', function () { $('modal-pin').classList.remove('active'); });
        $('btn-pin-ok').addEventListener('click', function () {
            var val = $('inp-pin').value.trim();
            if (state.pinMode === 'set') {
                if (!/^\d{4}$/.test(val)) {
                    $('pin-error').textContent = I18n.t('wrongPin');
                    $('pin-error').classList.remove('hidden');
                    return;
                }
                AppStorage.saveSettings({ parentalPin: val });
                $('modal-pin').classList.remove('active');
                if (state.pinCallback) state.pinCallback();
                return;
            }
            var saved = AppStorage.getSettings().parentalPin || '0000';
            if (val === saved) {
                $('modal-pin').classList.remove('active');
                if (state.pinCallback) state.pinCallback();
            } else {
                $('pin-error').textContent = I18n.t('wrongPin');
                $('pin-error').classList.remove('hidden');
            }
        });
    }

    function initPlayer() {
        PlayerEngine.init($('html5-player'), $('av-player'), {
            engine: function (eng) {
                $('osd-engine-badge').textContent = eng.toUpperCase();
            },
            buffering: function (isBuf) {
                $('player-spinner').classList.toggle('hidden', !isBuf);
                if (isBuf) $('player-spinner-text').textContent = I18n.t('playerBuffering');
            },
            reconnecting: function (attempt) {
                $('player-spinner').classList.remove('hidden');
                $('player-spinner-text').textContent = I18n.t('playerReconnecting', { n: attempt });
            },
            playing: function () {
                $('btn-p-play').textContent = '❚❚';
                $('player-error-box').classList.add('hidden');
            },
            paused: function () {
                $('btn-p-play').textContent = '▶';
            },
            time: function (cur, dur) {
                if (!state.playerItem || state.playerItem.type === 'live') return;
                $('osd-time-cur').textContent = formatTime(cur);
                $('osd-time-dur').textContent = formatTime(dur);
                if (dur > 0) {
                    $('osd-seek-fill').style.width = Math.min(100, (cur / dur) * 100) + '%';
                    if (Math.abs(cur - state.lastSavedTime) >= 10) {
                        state.lastSavedTime = cur;
                        AppStorage.setProgress(state.playlist.id, state.playerItem.type + ':' + state.playerItem.id, cur, dur);
                    }
                }
            },
            ended: function () {
                if (state.playerItem && state.playerItem.type === 'episode' && state.playerQueueIdx < state.playerQueue.length - 1) {
                    showToast(I18n.t('autoNextToast', { s: 2 }), 2000);
                    setTimeout(function () { playerStepQueue(1); }, 2000);
                }
            },
            error: function () {
                $('player-spinner').classList.add('hidden');
                $('player-error-box').classList.remove('hidden');
                showOsd(false);
                FocusManager.setFocus($('btn-player-retry'), true);
            }
        });
    }

    function boot() {
        TizenPlatform.init();
        var settings = AppStorage.getSettings();
        I18n.setLang(settings.language || 'ar');
        applyTranslations();
        bindEvents();
        initPlayer();
        updateClocks();
        setInterval(updateClocks, 15000);

        setTimeout(function () {
            var active = AppStorage.getActivePlaylist();
            if (active) {
                loadAndOpenPlaylist(active, settings.autoRefresh);
            } else {
                renderSetupScreen();
            }
        }, 700);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})(window);
