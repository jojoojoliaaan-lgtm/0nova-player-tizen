/* =====================================================
   0Nova Player — IPTV API Client
   Supports: Xtream Codes API, M3U/M3U8 Playlists, Short EPG
   ===================================================== */
(function (global) {
    'use strict';

    function xhrGet(url, timeoutMs) {
        return new Promise(function (resolve, reject) {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.timeout = timeoutMs || 25000;
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) return;
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(xhr.responseText);
                } else {
                    reject(new Error('HTTP ' + xhr.status));
                }
            };
            xhr.ontimeout = function () { reject(new Error('Network timeout')); };
            xhr.onerror = function () { reject(new Error('Network error / CORS')); };
            try { xhr.send(); } catch (e) { reject(e); }
        });
    }

    function xhrGetJson(url, timeoutMs) {
        return xhrGet(url, timeoutMs).then(function (text) {
            return JSON.parse(text);
        });
    }

    function decodeBase64Utf8(str) {
        if (!str) return '';
        try {
            var bin = global.atob(str);
            var out = '';
            for (var i = 0; i < bin.length; i++) {
                out += '%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2);
            }
            return decodeURIComponent(out);
        } catch (e) {
            try { return global.atob(str); } catch (e2) { return str; }
        }
    }

    function parseAttr(line, key) {
        var re = new RegExp(key + '="([^"]*)"', 'i');
        var m = line.match(re);
        return m ? m[1] : '';
    }

    function parseM3U(text) {
        var lines = String(text || '').split(/\r?\n/);
        var live = [];
        var movies = [];
        var series = [];
        var liveCatSet = {};
        var movieCatSet = {};
        var current = null;
        var idx = 1;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;
            if (line.indexOf('#EXTINF:') === 0) {
                var commaIdx = line.lastIndexOf(',');
                var title = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : ('Channel ' + idx);
                var group = parseAttr(line, 'group-title') || 'General';
                var logo = parseAttr(line, 'tvg-logo') || '';
                var tvgId = parseAttr(line, 'tvg-id') || '';
                current = {
                    name: title,
                    category: group,
                    image: logo,
                    epgId: tvgId
                };
            } else if (line.charAt(0) !== '#' && current) {
                var url = line;
                var lowerUrl = url.toLowerCase();
                var isMovie = lowerUrl.indexOf('/movie/') >= 0 || /\.(mp4|mkv|avi|mov|webm)(\?|$)/i.test(lowerUrl);
                var catId = current.category;
                if (isMovie) {
                    movieCatSet[catId] = true;
                    movies.push({
                        id: 'm_' + idx,
                        type: 'movie',
                        name: current.name,
                        categoryId: catId,
                        image: current.image,
                        url: url,
                        rating: '',
                        year: '',
                        ext: (lowerUrl.match(/\.([a-z0-9]{2,4})(\?|$)/i) || ['', 'mp4'])[1]
                    });
                } else {
                    liveCatSet[catId] = true;
                    live.push({
                        id: 'l_' + idx,
                        type: 'live',
                        num: live.length + 1,
                        name: current.name,
                        categoryId: catId,
                        image: current.image,
                        epgId: current.epgId,
                        url: url
                    });
                }
                current = null;
                idx++;
            }
        }

        var liveCategories = Object.keys(liveCatSet).map(function (c) {
            return { id: c, name: c };
        });
        var movieCategories = Object.keys(movieCatSet).map(function (c) {
            return { id: c, name: c };
        });

        return {
            account: { status: 'M3U', expDate: null, activeCons: '', maxCons: '' },
            liveCategories: liveCategories,
            liveStreams: live,
            movieCategories: movieCategories,
            movies: movies,
            seriesCategories: [],
            series: []
        };
    }

    function xtreamBase(playlist) {
        var s = String(playlist.server || '').trim().replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
        return s + '/player_api.php?username=' + encodeURIComponent(playlist.username) +
            '&password=' + encodeURIComponent(playlist.password);
    }

    function buildLiveStreamUrl(playlist, streamId, format) {
        var s = String(playlist.server || '').trim().replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
        var ext = format === 'ts' ? 'ts' : 'm3u8';
        return s + '/live/' + encodeURIComponent(playlist.username) + '/' +
            encodeURIComponent(playlist.password) + '/' + streamId + '.' + ext;
    }

    function buildMovieStreamUrl(playlist, streamId, ext) {
        var s = String(playlist.server || '').trim().replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
        return s + '/movie/' + encodeURIComponent(playlist.username) + '/' +
            encodeURIComponent(playlist.password) + '/' + streamId + '.' + (ext || 'mp4');
    }

    function buildEpisodeStreamUrl(playlist, episodeId, ext) {
        var s = String(playlist.server || '').trim().replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
        return s + '/series/' + encodeURIComponent(playlist.username) + '/' +
            encodeURIComponent(playlist.password) + '/' + episodeId + '.' + (ext || 'mp4');
    }

    function mapXtreamData(playlist, auth, liveCats, liveStreams, vodCats, vodStreams, seriesCats, seriesList) {
        var settings = global.AppStorage.getSettings();
        var fmt = settings.streamFormat || 'm3u8';
        var ui = (auth && auth.user_info) ? auth.user_info : {};

        return {
            account: {
                status: ui.status || 'Active',
                expDate: ui.exp_date ? Number(ui.exp_date) * 1000 : null,
                activeCons: ui.active_cons || '0',
                maxCons: ui.max_connections || '1'
            },
            liveCategories: (Array.isArray(liveCats) ? liveCats : []).map(function (c) {
                return { id: String(c.category_id), name: c.category_name || 'General' };
            }),
            liveStreams: (Array.isArray(liveStreams) ? liveStreams : []).map(function (s, idx) {
                return {
                    id: String(s.stream_id),
                    type: 'live',
                    num: s.num || (idx + 1),
                    name: s.name || ('Channel ' + (idx + 1)),
                    categoryId: String(s.category_id || ''),
                    image: s.stream_icon || '',
                    epgId: s.epg_channel_id || '',
                    url: buildLiveStreamUrl(playlist, s.stream_id, fmt),
                    streamId: s.stream_id
                };
            }),
            movieCategories: (Array.isArray(vodCats) ? vodCats : []).map(function (c) {
                return { id: String(c.category_id), name: c.category_name || 'Movies' };
            }),
            movies: (Array.isArray(vodStreams) ? vodStreams : []).map(function (m) {
                var ext = m.container_extension || 'mp4';
                return {
                    id: String(m.stream_id),
                    type: 'movie',
                    name: m.name || 'Movie',
                    categoryId: String(m.category_id || ''),
                    image: m.stream_icon || '',
                    rating: m.rating || '',
                    year: m.year || '',
                    ext: ext,
                    url: buildMovieStreamUrl(playlist, m.stream_id, ext)
                };
            }),
            seriesCategories: (Array.isArray(seriesCats) ? seriesCats : []).map(function (c) {
                return { id: String(c.category_id), name: c.category_name || 'Series' };
            }),
            series: (Array.isArray(seriesList) ? seriesList : []).map(function (sr) {
                return {
                    id: String(sr.series_id),
                    type: 'series',
                    name: sr.name || 'Series',
                    categoryId: String(sr.category_id || ''),
                    image: sr.cover || '',
                    plot: sr.plot || '',
                    genre: sr.genre || '',
                    rating: sr.rating || '',
                    year: sr.releaseDate || sr.year || ''
                };
            })
        };
    }

    var IptvApi = {
        buildLiveStreamUrl: buildLiveStreamUrl,

        loadPlaylist: function (playlist, forceRefresh) {
            if (!playlist) return Promise.reject(new Error('No playlist'));

            // Demo mode
            if (playlist.type === 'demo') {
                return Promise.resolve(global.DemoData.getCatalog());
            }

            // Check cache first
            if (!forceRefresh) {
                var cached = global.AppStorage.loadCache(playlist.id);
                if (cached) {
                    // Refresh live stream URLs if streamFormat changed
                    if (playlist.type !== 'm3u' && playlist.server && playlist.username) {
                        var fmt = global.AppStorage.getSettings().streamFormat || 'm3u8';
                        cached.liveStreams.forEach(function (ch) {
                            if (ch.streamId) {
                                ch.url = buildLiveStreamUrl(playlist, ch.streamId, fmt);
                            }
                        });
                    }
                    return Promise.resolve(cached);
                }
            }

            // M3U playlist
            if (playlist.type === 'm3u' || (playlist.m3uUrl && !playlist.username)) {
                return xhrGet(playlist.m3uUrl, 30000).then(function (text) {
                    var parsed = parseM3U(text);
                    global.AppStorage.saveCache(playlist.id, parsed);
                    return parsed;
                });
            }

            // Xtream Codes API (used by both XC and resolved Portal Code!)
            var base = xtreamBase(playlist);
            return xhrGetJson(base, 15000).then(function (auth) {
                if (!auth || !auth.user_info || Number(auth.user_info.auth) === 0) {
                    throw new Error('AUTH_FAILED');
                }
                return Promise.all([
                    xhrGetJson(base + '&action=get_live_categories', 20000).catch(function () { return []; }),
                    xhrGetJson(base + '&action=get_live_streams', 30000).catch(function () { return []; }),
                    xhrGetJson(base + '&action=get_vod_categories', 20000).catch(function () { return []; }),
                    xhrGetJson(base + '&action=get_vod_streams', 30000).catch(function () { return []; }),
                    xhrGetJson(base + '&action=get_series_categories', 20000).catch(function () { return []; }),
                    xhrGetJson(base + '&action=get_series', 30000).catch(function () { return []; })
                ]).then(function (results) {
                    var catalog = mapXtreamData(
                        playlist, auth,
                        results[0], results[1],
                        results[2], results[3],
                        results[4], results[5]
                    );
                    global.AppStorage.saveCache(playlist.id, catalog);
                    return catalog;
                });
            });
        },

        getVodInfo: function (playlist, vodId) {
            if (!playlist || playlist.type === 'demo' || playlist.type === 'm3u') {
                return Promise.resolve(null);
            }
            var url = xtreamBase(playlist) + '&action=get_vod_info&vod_id=' + encodeURIComponent(vodId);
            return xhrGetJson(url, 12000).then(function (res) {
                return res && res.info ? res.info : null;
            }).catch(function () { return null; });
        },

        getSeriesInfo: function (playlist, seriesId) {
            if (!playlist) return Promise.resolve(null);
            if (playlist.type === 'demo') {
                return Promise.resolve(global.DemoData.getSeriesDetail(seriesId));
            }
            if (playlist.type === 'm3u') {
                return Promise.resolve(null);
            }
            var url = xtreamBase(playlist) + '&action=get_series_info&series_id=' + encodeURIComponent(seriesId);
            return xhrGetJson(url, 15000).then(function (res) {
                if (!res || !res.episodes) return null;
                var seasons = [];
                Object.keys(res.episodes).sort(function (a, b) {
                    return Number(a) - Number(b);
                }).forEach(function (seasonNum) {
                    var eps = (res.episodes[seasonNum] || []).map(function (ep) {
                        var ext = ep.container_extension || 'mp4';
                        return {
                            id: String(ep.id),
                            episodeNum: ep.episode_num || 1,
                            seasonNum: Number(seasonNum),
                            title: ep.title || ('Episode ' + ep.episode_num),
                            duration: (ep.info && ep.info.duration) ? ep.info.duration : '',
                            image: (ep.info && ep.info.movie_image) ? ep.info.movie_image : '',
                            plot: (ep.info && ep.info.plot) ? ep.info.plot : '',
                            ext: ext,
                            url: buildEpisodeStreamUrl(playlist, ep.id, ext)
                        };
                    });
                    seasons.push({ seasonNum: Number(seasonNum), episodes: eps });
                });
                return {
                    info: res.info || {},
                    seasons: seasons
                };
            }).catch(function () { return null; });
        },

        getShortEpg: function (playlist, streamId) {
            if (!playlist || playlist.type === 'demo' || playlist.type === 'm3u' || !streamId) {
                return Promise.resolve([]);
            }
            var url = xtreamBase(playlist) + '&action=get_short_epg&stream_id=' +
                encodeURIComponent(streamId) + '&limit=4';
            return xhrGetJson(url, 8000).then(function (res) {
                var list = (res && Array.isArray(res.epg_listings)) ? res.epg_listings : [];
                return list.map(function (item) {
                    return {
                        title: decodeBase64Utf8(item.title),
                        desc: decodeBase64Utf8(item.description),
                        start: item.start || '',
                        end: item.end || '',
                        startTs: item.start_timestamp ? Number(item.start_timestamp) * 1000 : 0,
                        stopTs: item.stop_timestamp ? Number(item.stop_timestamp) * 1000 : 0
                    };
                });
            }).catch(function () { return []; });
        }
    };

    global.IptvApi = IptvApi;
})(window);
