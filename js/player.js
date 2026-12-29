/* =====================================================
   0Nova Player — Unified Playback Engine
   Supports Samsung Tizen AVPlay + HTML5 <video> + HLS.js
   Features: auto-reconnect, aspect ratios, tracks, seek, progress saving
   ===================================================== */
(function (global) {
    'use strict';

    var ASPECT_MODES = ['fit', 'fill', '16:9', '4:3'];
    var activeEngine = 'html5'; // 'avplay' | 'html5'
    var hlsInstance = null;
    var videoEl = null;
    var avObjEl = null;
    var currentUrl = '';
    var currentMeta = null;
    var isPlaying = false;
    var aspectIdx = 0;
    var retryCount = 0;
    var maxRetries = 3;
    var retryTimer = null;
    var timeTimer = null;
    var callbacks = {};

    function pickEngine() {
        var pref = global.AppStorage.getSettings().playerEngine || 'auto';
        if (pref === 'html5') return 'html5';
        if (pref === 'avplay' && global.TizenPlatform.hasAVPlay()) return 'avplay';
        // Auto: prefer AVPlay on real Samsung TVs
        return global.TizenPlatform.hasAVPlay() ? 'avplay' : 'html5';
    }

    function clearTimers() {
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        if (timeTimer) { clearInterval(timeTimer); timeTimer = null; }
    }

    function destroyHls() {
        if (hlsInstance) {
            try { hlsInstance.destroy(); } catch (e) {}
            hlsInstance = null;
        }
    }

    function emit(name, arg1, arg2) {
        if (typeof callbacks[name] === 'function') {
            callbacks[name](arg1, arg2);
        }
    }

    function scheduleRetry() {
        if (!global.AppStorage.getSettings().autoReconnect) {
            emit('error', 'PLAYBACK_ERROR');
            return;
        }
        if (retryCount >= maxRetries) {
            emit('error', 'PLAYBACK_ERROR');
            return;
        }
        retryCount++;
        emit('reconnecting', retryCount);
        retryTimer = setTimeout(function () {
            startPlayback(currentUrl, currentMeta, true);
        }, 2000);
    }

    function startHtml5(url, startTime) {
        activeEngine = 'html5';
        if (avObjEl) avObjEl.style.display = 'none';
        if (videoEl) videoEl.style.display = 'block';
        destroyHls();

        var isHls = /\.m3u8(\?|$)/i.test(url);
        if (isHls && global.Hls && global.Hls.isSupported()) {
            hlsInstance = new global.Hls({
                enableWorker: true,
                lowLatencyMode: true,
                maxBufferLength: 30
            });
            hlsInstance.loadSource(url);
            hlsInstance.attachMedia(videoEl);
            hlsInstance.on(global.Hls.Events.MANIFEST_PARSED, function () {
                if (startTime > 0) {
                    try { videoEl.currentTime = startTime; } catch (e) {}
                }
                videoEl.play().catch(function () {});
            });
            hlsInstance.on(global.Hls.Events.ERROR, function (evt, data) {
                if (data && data.fatal) {
                    if (data.type === global.Hls.ErrorTypes.NETWORK_ERROR) {
                        scheduleRetry();
                    } else if (data.type === global.Hls.ErrorTypes.MEDIA_ERROR) {
                        try { hlsInstance.recoverMediaError(); } catch (e) { scheduleRetry(); }
                    } else {
                        scheduleRetry();
                    }
                }
            });
        } else {
            videoEl.src = url;
            videoEl.load();
            if (startTime > 0) {
                videoEl.onloadedmetadata = function () {
                    try { videoEl.currentTime = startTime; } catch (e) {}
                    videoEl.play().catch(function () {});
                };
            } else {
                videoEl.play().catch(function () {});
            }
        }
        applyAspectHtml5();
    }

    function startAvPlay(url, startTime) {
        activeEngine = 'avplay';
        var av = global.webapis.avplay;
        if (videoEl) videoEl.style.display = 'none';
        if (avObjEl) avObjEl.style.display = 'block';

        try {
            try { av.stop(); } catch (e1) {}
            try { av.close(); } catch (e2) {}
            av.open(url);
            av.setDisplayRect(0, 0, global.innerWidth || 1920, global.innerHeight || 1080);
            applyAspectAvPlay();

            av.setListener({
                onbufferingstart: function () { emit('buffering', true); },
                onbufferingprogress: function () {},
                onbufferingcomplete: function () {
                    emit('buffering', false);
                    retryCount = 0;
                },
                onstreamcompleted: function () {
                    isPlaying = false;
                    emit('ended');
                },
                onerror: function () {
                    scheduleRetry();
                }
            });

            emit('buffering', true);
            av.prepareAsync(function () {
                if (startTime > 0) {
                    try { av.seekTo(Math.floor(startTime * 1000)); } catch (e) {}
                }
                try {
                    av.play();
                    isPlaying = true;
                    emit('playing');
                    emit('buffering', false);
                } catch (e) {
                    scheduleRetry();
                }
            }, function () {
                scheduleRetry();
            });

            timeTimer = setInterval(function () {
                try {
                    var cur = av.getCurrentTime() / 1000;
                    var dur = av.getDuration() / 1000;
                    emit('time', cur, dur);
                } catch (e) {}
            }, 1000);
        } catch (err) {
            // Fallback seamlessly to HTML5 if AVPlay throws
            startHtml5(url, startTime);
        }
    }

    function applyAspectHtml5() {
        if (!videoEl) return;
        var mode = ASPECT_MODES[aspectIdx];
        videoEl.style.width = '100%';
        videoEl.style.height = '100%';
        if (mode === 'fit') {
            videoEl.style.objectFit = 'contain';
        } else if (mode === 'fill') {
            videoEl.style.objectFit = 'cover';
        } else if (mode === '16:9') {
            videoEl.style.objectFit = 'fill';
        } else {
            videoEl.style.objectFit = 'contain';
            videoEl.style.width = '75%';
            videoEl.style.margin = '0 auto';
        }
    }

    function applyAspectAvPlay() {
        if (!global.TizenPlatform.hasAVPlay()) return;
        var av = global.webapis.avplay;
        var mode = ASPECT_MODES[aspectIdx];
        try {
            if (mode === 'fill') av.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN');
            else if (mode === 'fit') av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
            else av.setDisplayMethod('PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO');
        } catch (e) {}
    }

    function startPlayback(url, meta, isRetry) {
        if (!url) {
            emit('error', 'EMPTY_URL');
            return;
        }
        clearTimers();
        currentUrl = url;
        currentMeta = meta || {};
        if (!isRetry) retryCount = 0;

        var startTime = (!isRetry && currentMeta.startTime) ? Number(currentMeta.startTime) : 0;
        var engine = pickEngine();
        emit('engine', engine);
        emit('buffering', true);

        if (engine === 'avplay') {
            startAvPlay(url, startTime);
        } else {
            startHtml5(url, startTime);
        }
    }

    var Player = {
        init: function (videoElement, avObjectElement, cbs) {
            videoEl = videoElement;
            avObjEl = avObjectElement;
            callbacks = cbs || {};

            if (videoEl) {
                videoEl.addEventListener('waiting', function () { emit('buffering', true); });
                videoEl.addEventListener('playing', function () {
                    isPlaying = true;
                    retryCount = 0;
                    emit('buffering', false);
                    emit('playing');
                });
                videoEl.addEventListener('pause', function () {
                    isPlaying = false;
                    emit('paused');
                });
                videoEl.addEventListener('timeupdate', function () {
                    emit('time', videoEl.currentTime || 0, isFinite(videoEl.duration) ? videoEl.duration : 0);
                });
                videoEl.addEventListener('ended', function () {
                    isPlaying = false;
                    emit('ended');
                });
                videoEl.addEventListener('error', function () {
                    if (currentUrl) scheduleRetry();
                });
            }
        },

        play: function (url, meta) {
            startPlayback(url, meta, false);
        },

        stop: function () {
            clearTimers();
            currentUrl = '';
            isPlaying = false;
            destroyHls();
            if (activeEngine === 'avplay' && global.TizenPlatform.hasAVPlay()) {
                try { global.webapis.avplay.stop(); } catch (e) {}
                try { global.webapis.avplay.close(); } catch (e) {}
            }
            if (videoEl) {
                try { videoEl.pause(); } catch (e) {}
                videoEl.removeAttribute('src');
                try { videoEl.load(); } catch (e) {}
                videoEl.style.display = 'none';
            }
            if (avObjEl) {
                avObjEl.style.display = 'none';
            }
        },

        togglePause: function () {
            if (activeEngine === 'avplay' && global.TizenPlatform.hasAVPlay()) {
                var av = global.webapis.avplay;
                try {
                    if (isPlaying) { av.pause(); isPlaying = false; emit('paused'); }
                    else { av.play(); isPlaying = true; emit('playing'); }
                } catch (e) {}
                return isPlaying;
            }
            if (videoEl) {
                if (videoEl.paused) {
                    videoEl.play().catch(function () {});
                    return true;
                } else {
                    videoEl.pause();
                    return false;
                }
            }
            return isPlaying;
        },

        seekBy: function (deltaSeconds) {
            if (activeEngine === 'avplay' && global.TizenPlatform.hasAVPlay()) {
                try {
                    var av = global.webapis.avplay;
                    if (deltaSeconds >= 0) av.jumpForward(deltaSeconds * 1000);
                    else av.jumpBackward(Math.abs(deltaSeconds) * 1000);
                } catch (e) {}
                return;
            }
            if (videoEl && isFinite(videoEl.duration)) {
                var target = Math.max(0, Math.min(videoEl.duration - 1, (videoEl.currentTime || 0) + deltaSeconds));
                try { videoEl.currentTime = target; } catch (e) {}
            }
        },

        cycleAspect: function () {
            aspectIdx = (aspectIdx + 1) % ASPECT_MODES.length;
            if (activeEngine === 'avplay') applyAspectAvPlay();
            else applyAspectHtml5();
            return ASPECT_MODES[aspectIdx];
        },

        getAspect: function () {
            return ASPECT_MODES[aspectIdx];
        },

        getEngine: function () {
            return activeEngine;
        },

        isPlaying: function () {
            return isPlaying;
        },

        getTracks: function () {
            var audio = [];
            var subs = [];
            if (activeEngine === 'avplay' && global.TizenPlatform.hasAVPlay()) {
                try {
                    var info = global.webapis.avplay.getTotalTrackInfo() || [];
                    info.forEach(function (t) {
                        var extra = {};
                        try { extra = JSON.parse(t.extra_info || '{}'); } catch (e) {}
                        if (t.type === 'AUDIO') {
                            audio.push({ index: t.index, label: extra.language || ('Audio ' + (audio.length + 1)) });
                        } else if (t.type === 'TEXT') {
                            subs.push({ index: t.index, label: extra.track_lang || ('Sub ' + (subs.length + 1)) });
                        }
                    });
                } catch (e) {}
            } else if (hlsInstance) {
                (hlsInstance.audioTracks || []).forEach(function (t, i) {
                    audio.push({ index: i, label: t.name || t.lang || ('Audio ' + (i + 1)) });
                });
                (hlsInstance.subtitleTracks || []).forEach(function (t, i) {
                    subs.push({ index: i, label: t.name || t.lang || ('Sub ' + (i + 1)) });
                });
            }
            return { audio: audio, subs: subs };
        },

        setAudioTrack: function (index) {
            if (activeEngine === 'avplay' && global.TizenPlatform.hasAVPlay()) {
                try { global.webapis.avplay.setSelectTrack('AUDIO', index); } catch (e) {}
            } else if (hlsInstance) {
                try { hlsInstance.audioTrack = index; } catch (e) {}
            }
        },

        setSubtitleTrack: function (index) {
            if (activeEngine === 'avplay' && global.TizenPlatform.hasAVPlay()) {
                try {
                    if (index < 0) global.webapis.avplay.setSilentSubtitle(true);
                    else {
                        global.webapis.avplay.setSilentSubtitle(false);
                        global.webapis.avplay.setSelectTrack('TEXT', index);
                    }
                } catch (e) {}
            } else if (hlsInstance) {
                try { hlsInstance.subtitleTrack = index; } catch (e) {}
            }
        }
    };

    global.PlayerEngine = Player;
})(window);
