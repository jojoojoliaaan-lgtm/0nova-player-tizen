/* =====================================================
   0Nova Player — Samsung Tizen TV Platform Wrapper
   ===================================================== */
(function (global) {
    'use strict';

    var TV_KEYS = [
        'MediaPlayPause',
        'MediaPlay',
        'MediaPause',
        'MediaStop',
        'MediaFastForward',
        'MediaRewind',
        'ChannelUp',
        'ChannelDown',
        'ColorF0Red',
        'ColorF1Green',
        'ColorF2Yellow',
        'ColorF3Blue',
        'Info',
        '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
    ];

    var KEY = {
        LEFT: 37,
        UP: 38,
        RIGHT: 39,
        DOWN: 40,
        ENTER: 13,
        BACK: 10009,       // Samsung Tizen Return key
        ESC: 27,           // Desktop testing fallback
        BACKSPACE: 8,
        PLAY_PAUSE: 10252,
        PLAY: 415,
        PAUSE: 19,
        STOP: 413,
        FF: 417,
        RW: 412,
        CH_UP: 427,
        CH_DOWN: 428,
        RED: 403,
        GREEN: 404,
        YELLOW: 405,
        BLUE: 406,
        INFO: 457
    };

    var TizenPlatform = {
        KEYS: KEY,

        isTizen: function () {
            return typeof global.tizen !== 'undefined';
        },

        hasAVPlay: function () {
            return Boolean(global.webapis && global.webapis.avplay);
        },

        init: function () {
            if (!TizenPlatform.isTizen()) return;
            try {
                if (global.tizen.tvinputdevice && typeof global.tizen.tvinputdevice.registerKey === 'function') {
                    TV_KEYS.forEach(function (name) {
                        try {
                            global.tizen.tvinputdevice.registerKey(name);
                        } catch (e) {}
                    });
                }
            } catch (e) {}

            // Prevent screensaver during video playback
            try {
                if (global.webapis && global.webapis.appcommon) {
                    global.webapis.appcommon.setScreenSaver(
                        global.webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF
                    );
                }
            } catch (e) {}
        },

        exitApp: function () {
            try {
                if (TizenPlatform.isTizen() && global.tizen.application) {
                    global.tizen.application.getCurrentApplication().exit();
                    return;
                }
            } catch (e) {}
            try { global.close(); } catch (e2) {}
        }
    };

    global.TizenPlatform = TizenPlatform;
})(window);
