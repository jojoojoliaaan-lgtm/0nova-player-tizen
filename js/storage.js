/* =====================================================
   0Nova Player — Local Storage & Persistence Layer
   ===================================================== */
(function (global) {
    'use strict';

    var PREFIX = 'nova0_';
    var KEYS = {
        SETTINGS: PREFIX + 'settings',
        PLAYLISTS: PREFIX + 'playlists',
        ACTIVE_PLAYLIST: PREFIX + 'active_playlist',
        PORTAL_CODES: PREFIX + 'portal_codes',
        FAVORITES: PREFIX + 'favorites',
        HISTORY: PREFIX + 'history',
        PROGRESS: PREFIX + 'progress',
        DEVICE: PREFIX + 'device',
        CACHE_PREFIX: PREFIX + 'cache_'
    };

    var DEFAULT_SETTINGS = {
        language: 'ar',
        playerEngine: 'auto',      // auto | avplay | html5
        streamFormat: 'm3u8',      // m3u8 | ts
        autoRefresh: true,
        autoReconnect: true,
        portalApiUrl: '',          // Optional remote JSON or REST API URL
        parentalEnabled: false,
        parentalPin: '0000'
    };

    function readJson(key, fallback) {
        try {
            var raw = global.localStorage.getItem(key);
            if (!raw) return fallback;
            return JSON.parse(raw);
        } catch (e) {
            return fallback;
        }
    }

    function writeJson(key, value) {
        try {
            global.localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) {
            return false;
        }
    }

    function randomHex(len) {
        var out = '';
        var chars = '0123456789ABCDEF';
        for (var i = 0; i < len; i++) {
            out += chars.charAt(Math.floor(Math.random() * 16));
        }
        return out;
    }

    function genMac() {
        return [
            '00', '1A',
            randomHex(2), randomHex(2), randomHex(2), randomHex(2)
        ].join(':');
    }

    function genId() {
        return 'pl_' + Date.now() + '_' + randomHex(4);
    }

    var Storage = {
        getDeviceInfo: function () {
            var info = readJson(KEYS.DEVICE, null);
            if (!info || !info.mac || !info.deviceId) {
                var realId = '';
                try {
                    if (global.webapis && global.webapis.productinfo && typeof global.webapis.productinfo.getDuid === 'function') {
                        realId = String(global.webapis.productinfo.getDuid() || '');
                    }
                } catch (e) {}
                info = {
                    mac: genMac(),
                    deviceId: realId ? realId.slice(0, 12).toUpperCase() : ('TV-' + randomHex(4) + '-' + randomHex(4))
                };
                writeJson(KEYS.DEVICE, info);
            }
            return info;
        },

        getSettings: function () {
            var s = readJson(KEYS.SETTINGS, {});
            var merged = {};
            Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
                merged[k] = s[k] !== undefined ? s[k] : DEFAULT_SETTINGS[k];
            });
            return merged;
        },

        saveSettings: function (partial) {
            var current = Storage.getSettings();
            Object.keys(partial).forEach(function (k) {
                current[k] = partial[k];
            });
            writeJson(KEYS.SETTINGS, current);
            return current;
        },

        getPlaylists: function () {
            return readJson(KEYS.PLAYLISTS, []);
        },

        savePlaylist: function (playlist) {
            var list = Storage.getPlaylists();
            if (!playlist.id) {
                playlist.id = genId();
                playlist.createdAt = Date.now();
                list.push(playlist);
            } else {
                var idx = -1;
                for (var i = 0; i < list.length; i++) {
                    if (list[i].id === playlist.id) {
                        idx = i;
                        break;
                    }
                }
                if (idx >= 0) {
                    playlist.createdAt = list[idx].createdAt || Date.now();
                    list[idx] = playlist;
                } else {
                    playlist.createdAt = Date.now();
                    list.push(playlist);
                }
            }
            writeJson(KEYS.PLAYLISTS, list);
            return playlist;
        },

        deletePlaylist: function (id) {
            var list = Storage.getPlaylists().filter(function (p) { return p.id !== id; });
            writeJson(KEYS.PLAYLISTS, list);
            Storage.clearPlaylistCache(id);
            if (Storage.getActivePlaylistId() === id) {
                Storage.setActivePlaylistId(list.length ? list[0].id : '');
            }
            return list;
        },

        getActivePlaylistId: function () {
            try {
                return global.localStorage.getItem(KEYS.ACTIVE_PLAYLIST) || '';
            } catch (e) {
                return '';
            }
        },

        setActivePlaylistId: function (id) {
            try {
                if (id) global.localStorage.setItem(KEYS.ACTIVE_PLAYLIST, id);
                else global.localStorage.removeItem(KEYS.ACTIVE_PLAYLIST);
            } catch (e) {}
        },

        getActivePlaylist: function () {
            var id = Storage.getActivePlaylistId();
            var list = Storage.getPlaylists();
            if (!list.length) return null;
            for (var i = 0; i < list.length; i++) {
                if (list[i].id === id) return list[i];
            }
            return list[0];
        },

        // Local Portal Code Registry (code -> { server, name })
        getPortalCodes: function () {
            return readJson(KEYS.PORTAL_CODES, {});
        },

        setPortalCode: function (code, serverUrl, name) {
            var cleanCode = String(code || '').trim().toUpperCase();
            if (!cleanCode) return null;
            var map = Storage.getPortalCodes();
            map[cleanCode] = {
                code: cleanCode,
                server: String(serverUrl || '').trim().replace(/\/+$/, ''),
                name: String(name || cleanCode).trim(),
                updatedAt: Date.now()
            };
            writeJson(KEYS.PORTAL_CODES, map);
            return map[cleanCode];
        },

        deletePortalCode: function (code) {
            var cleanCode = String(code || '').trim().toUpperCase();
            var map = Storage.getPortalCodes();
            delete map[cleanCode];
            writeJson(KEYS.PORTAL_CODES, map);
            return map;
        },

        // Favorites (keyed by playlistId)
        getFavorites: function (playlistId) {
            var all = readJson(KEYS.FAVORITES, {});
            return all[playlistId] || [];
        },

        isFavorite: function (playlistId, type, itemId) {
            var list = Storage.getFavorites(playlistId);
            var key = type + ':' + itemId;
            for (var i = 0; i < list.length; i++) {
                if (list[i].key === key) return true;
            }
            return false;
        },

        toggleFavorite: function (playlistId, item) {
            var all = readJson(KEYS.FAVORITES, {});
            var list = all[playlistId] || [];
            var key = item.type + ':' + item.id;
            var foundIdx = -1;
            for (var i = 0; i < list.length; i++) {
                if (list[i].key === key) {
                    foundIdx = i;
                    break;
                }
            }
            var added = false;
            if (foundIdx >= 0) {
                list.splice(foundIdx, 1);
            } else {
                list.unshift({
                    key: key,
                    type: item.type,
                    id: item.id,
                    name: item.name,
                    image: item.image || '',
                    categoryId: item.categoryId || '',
                    url: item.url || '',
                    rating: item.rating || '',
                    ext: item.ext || '',
                    addedAt: Date.now()
                });
                added = true;
            }
            all[playlistId] = list.slice(0, 300);
            writeJson(KEYS.FAVORITES, all);
            return added;
        },

        // Recently Watched / History
        getHistory: function (playlistId) {
            var all = readJson(KEYS.HISTORY, {});
            return all[playlistId] || [];
        },

        pushHistory: function (playlistId, item) {
            var all = readJson(KEYS.HISTORY, {});
            var list = all[playlistId] || [];
            var key = item.type + ':' + item.id;
            list = list.filter(function (x) { return x.key !== key; });
            list.unshift({
                key: key,
                type: item.type,
                id: item.id,
                name: item.name,
                subtitle: item.subtitle || '',
                image: item.image || '',
                categoryId: item.categoryId || '',
                url: item.url || '',
                ext: item.ext || '',
                seriesId: item.seriesId || '',
                seasonNum: item.seasonNum || 0,
                episodeNum: item.episodeNum || 0,
                watchedAt: Date.now()
            });
            all[playlistId] = list.slice(0, 40);
            writeJson(KEYS.HISTORY, all);
            return all[playlistId];
        },

        clearHistory: function (playlistId) {
            var all = readJson(KEYS.HISTORY, {});
            delete all[playlistId];
            writeJson(KEYS.HISTORY, all);
        },

        // Resume Progress (seconds)
        getProgress: function (playlistId, key) {
            var all = readJson(KEYS.PROGRESS, {});
            var p = all[playlistId] || {};
            return p[key] || null;
        },

        setProgress: function (playlistId, key, currentTime, duration) {
            if (!playlistId || !key || !duration || duration < 15) return;
            var all = readJson(KEYS.PROGRESS, {});
            if (!all[playlistId]) all[playlistId] = {};
            if (currentTime / duration > 0.94) {
                delete all[playlistId][key];
            } else {
                all[playlistId][key] = {
                    time: Math.floor(currentTime),
                    duration: Math.floor(duration),
                    updatedAt: Date.now()
                };
            }
            writeJson(KEYS.PROGRESS, all);
        },

        // Cache helpers (playlist catalog caching with TTL)
        saveCache: function (playlistId, data) {
            try {
                var payload = { ts: Date.now(), data: data };
                global.localStorage.setItem(KEYS.CACHE_PREFIX + playlistId, JSON.stringify(payload));
            } catch (e) {
                // Quota exceeded for huge playlists — ignore silently
            }
        },

        loadCache: function (playlistId, maxAgeMs) {
            var maxAge = maxAgeMs || (6 * 60 * 60 * 1000);
            var payload = readJson(KEYS.CACHE_PREFIX + playlistId, null);
            if (!payload || !payload.data) return null;
            if (Date.now() - payload.ts > maxAge) return null;
            return payload.data;
        },

        clearPlaylistCache: function (playlistId) {
            try {
                global.localStorage.removeItem(KEYS.CACHE_PREFIX + playlistId);
            } catch (e) {}
        },

        clearAllCaches: function () {
            try {
                var toRemove = [];
                for (var i = 0; i < global.localStorage.length; i++) {
                    var k = global.localStorage.key(i);
                    if (k && k.indexOf(KEYS.CACHE_PREFIX) === 0) {
                        toRemove.push(k);
                    }
                }
                toRemove.forEach(function (k) { global.localStorage.removeItem(k); });
            } catch (e) {}
        },

        resetAll: function () {
            try {
                var toRemove = [];
                for (var i = 0; i < global.localStorage.length; i++) {
                    var k = global.localStorage.key(i);
                    if (k && k.indexOf(PREFIX) === 0) {
                        toRemove.push(k);
                    }
                }
                toRemove.forEach(function (k) { global.localStorage.removeItem(k); });
            } catch (e) {}
        }
    };

    global.AppStorage = Storage;
})(window);
