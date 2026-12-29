/* =====================================================
   0Nova Player — Portal Code & Activation Code Resolver
   Supports:
   1. Direct server URL / host:port pasted into the Code field
   2. Local Portal Code Registry (Settings -> Portal Codes)
   3. Remote JSON map (e.g. GitHub Gist / raw JSON / Pages)
      Format A: { "92050583": "http://server:8080" }
      Format B: { "92050583": { "server": "http://...", "name": "..." } }
      Format C: { "portals": { "92050583": { ... } } } or array [{code, server, name}]
   4. Remote REST API endpoint
      e.g. https://api.example.com/resolve?code={code}
      Returns { "server": "http://..." } or { "url": "...", "username": "...", "password": "..." }
   ===================================================== */
(function (global) {
    'use strict';

    function normalizeUrl(input) {
        var s = String(input || '').trim().replace(/\s+/g, '');
        if (!s) return '';
        if (/^https?:\/\//i.test(s)) {
            return s.replace(/\/+$/, '');
        }
        // Looks like domain:port or IP:port or domain.tld
        if (/^[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(s) && s.indexOf('.') > 0) {
            return ('http://' + s).replace(/\/+$/, '');
        }
        return '';
    }

    function httpGetJson(url, timeoutMs) {
        return new Promise(function (resolve, reject) {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.timeout = timeoutMs || 10000;
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) return;
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        var data = JSON.parse(xhr.responseText);
                        resolve(data);
                    } catch (e) {
                        reject(new Error('Invalid JSON response'));
                    }
                } else {
                    reject(new Error('HTTP ' + xhr.status));
                }
            };
            xhr.ontimeout = function () { reject(new Error('Timeout')); };
            xhr.onerror = function () { reject(new Error('Network error')); };
            try { xhr.send(); } catch (e) { reject(e); }
        });
    }

    function lookupInJson(json, codeUpper) {
        if (!json) return null;

        // Direct API response { server / url / host }
        if (typeof json === 'object' && !Array.isArray(json)) {
            if (json.server || json.url || json.portal_url || json.host || json.m3u_url) {
                return {
                    server: normalizeUrl(json.server || json.url || json.portal_url || json.host || ''),
                    m3uUrl: json.m3u_url || json.m3u || '',
                    username: json.username || '',
                    password: json.password || '',
                    name: json.name || codeUpper
                };
            }
        }

        // Wrapped under portals / codes
        var container = (json.portals || json.codes || json.data || json);

        if (Array.isArray(container)) {
            for (var i = 0; i < container.length; i++) {
                var row = container[i];
                if (row && String(row.code || '').trim().toUpperCase() === codeUpper) {
                    return {
                        server: normalizeUrl(row.server || row.url || row.host || ''),
                        m3uUrl: row.m3u_url || row.m3u || '',
                        username: row.username || '',
                        password: row.password || '',
                        name: row.name || codeUpper
                    };
                }
            }
            return null;
        }

        // Object map: match case-insensitively
        var keys = Object.keys(container);
        for (var k = 0; k < keys.length; k++) {
            var key = keys[k];
            if (key.trim().toUpperCase() === codeUpper) {
                var val = container[key];
                if (typeof val === 'string') {
                    var isM3u = /\.m3u8?(\?|$)/i.test(val) || /get\.php\?/i.test(val);
                    return {
                        server: isM3u ? '' : normalizeUrl(val),
                        m3uUrl: isM3u ? val.trim() : '',
                        name: codeUpper
                    };
                }
                if (val && typeof val === 'object') {
                    return {
                        server: normalizeUrl(val.server || val.url || val.host || ''),
                        m3uUrl: val.m3u_url || val.m3u || '',
                        username: val.username || '',
                        password: val.password || '',
                        name: val.name || codeUpper
                    };
                }
            }
        }
        return null;
    }

    var PortalResolver = {
        normalizeUrl: normalizeUrl,

        resolve: function (rawCode) {
            var clean = String(rawCode || '').trim();
            if (!clean) {
                return Promise.reject(new Error('EMPTY_CODE'));
            }

            // 1. Direct URL or host:port
            var direct = normalizeUrl(clean);
            if (direct && (clean.indexOf('http://') === 0 || clean.indexOf('https://') === 0 || clean.indexOf('.') > 0)) {
                var isM3u = /\.m3u8?(\?|$)/i.test(clean) || /get\.php\?/i.test(clean);
                return Promise.resolve({
                    server: isM3u ? '' : direct,
                    m3uUrl: isM3u ? clean : '',
                    name: clean,
                    source: 'direct'
                });
            }

            var codeUpper = clean.toUpperCase();

            // 2. Local Portal Code Registry
            var localMap = global.AppStorage.getPortalCodes();
            if (localMap && localMap[codeUpper] && localMap[codeUpper].server) {
                return Promise.resolve({
                    server: normalizeUrl(localMap[codeUpper].server),
                    m3uUrl: '',
                    name: localMap[codeUpper].name || codeUpper,
                    source: 'local'
                });
            }

            // 3. Optional remote JSON / API URL configured in Settings
            var settings = global.AppStorage.getSettings();
            var apiUrl = String(settings.portalApiUrl || '').trim();
            if (!apiUrl) {
                return Promise.reject(new Error('NOT_FOUND'));
            }

            var requestUrl = apiUrl;
            if (apiUrl.indexOf('{code}') >= 0) {
                requestUrl = apiUrl.replace(/\{code\}/g, encodeURIComponent(codeUpper));
            } else if (!/\.json(\?|$)/i.test(apiUrl)) {
                requestUrl += (apiUrl.indexOf('?') >= 0 ? '&' : '?') + 'code=' + encodeURIComponent(codeUpper);
            }

            return httpGetJson(requestUrl, 10000).then(function (json) {
                var match = lookupInJson(json, codeUpper);
                if (match && (match.server || match.m3uUrl)) {
                    match.source = 'remote';
                    return match;
                }
                throw new Error('NOT_FOUND');
            });
        }
    };

    global.PortalResolver = PortalResolver;
})(window);
