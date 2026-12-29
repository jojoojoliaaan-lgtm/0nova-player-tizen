/* =====================================================
   0Nova Player — Spatial 2D D-Pad / TV Remote Focus Manager
   ===================================================== */
(function (global) {
    'use strict';

    var currentEl = null;

    function getScopeRoot() {
        // Active modal takes priority over active screen
        var modals = document.querySelectorAll('.modal-overlay.active');
        if (modals.length) return modals[modals.length - 1];
        return document.querySelector('.screen.active') || document.body;
    }

    function isVisible(el) {
        if (!el || el.disabled) return false;
        if (el.offsetParent === null) return false;
        var rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function getFocusables(root) {
        var nodes = root.querySelectorAll('.focusable');
        var list = [];
        for (var i = 0; i < nodes.length; i++) {
            if (isVisible(nodes[i])) list.push(nodes[i]);
        }
        return list;
    }

    function focusElement(el, preventScroll) {
        if (!el) return;
        if (currentEl && currentEl !== el) {
            currentEl.classList.remove('focused');
        }
        currentEl = el;
        currentEl.classList.add('focused');
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
            try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
        } else {
            // Blur active input if moving focus away from input
            if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
                try { document.activeElement.blur(); } catch (e) {}
            }
        }
        if (!preventScroll) {
            try {
                el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
            } catch (e) {
                try { el.scrollIntoView(false); } catch (e2) {}
            }
        }
    }

    function move(direction) {
        var root = getScopeRoot();
        var list = getFocusables(root);
        if (!list.length) return;

        if (!currentEl || !root.contains(currentEl) || !isVisible(currentEl)) {
            focusElement(list[0]);
            return;
        }

        // If inside a text input and pressing left/right, let cursor move inside non-empty input unless holding edge
        var curRect = currentEl.getBoundingClientRect();
        var cx = curRect.left + curRect.width / 2;
        var cy = curRect.top + curRect.height / 2;

        var best = null;
        var bestScore = Infinity;

        for (var i = 0; i < list.length; i++) {
            var cand = list[i];
            if (cand === currentEl) continue;
            var r = cand.getBoundingClientRect();
            var nx = r.left + r.width / 2;
            var ny = r.top + r.height / 2;
            var dx = nx - cx;
            var dy = ny - cy;

            var valid = false;
            var primary = 0;
            var secondary = 0;

            if (direction === 'right') {
                valid = dx > 8;
                primary = dx;
                secondary = Math.abs(dy);
            } else if (direction === 'left') {
                valid = dx < -8;
                primary = -dx;
                secondary = Math.abs(dy);
            } else if (direction === 'down') {
                valid = dy > 8;
                primary = dy;
                secondary = Math.abs(dx);
            } else if (direction === 'up') {
                valid = dy < -8;
                primary = -dy;
                secondary = Math.abs(dx);
            }

            if (!valid) continue;

            // Strongly favor elements aligned on the same row/column
            var penalty = secondary * 2.4;
            var score = Math.sqrt(primary * primary + penalty * penalty);
            if (score < bestScore) {
                bestScore = score;
                best = cand;
            }
        }

        if (best) {
            focusElement(best);
        }
    }

    var FocusManager = {
        getCurrent: function () { return currentEl; },
        setFocus: function (el, preventScroll) { focusElement(el, preventScroll); },
        focusFirst: function (selector) {
            var root = selector ? document.querySelector(selector) : getScopeRoot();
            if (!root) return;
            var list = getFocusables(root);
            if (list.length) focusElement(list[0], true);
        },
        move: move,
        activate: function () {
            if (!currentEl) return false;
            if (currentEl.tagName === 'INPUT') {
                try { currentEl.focus(); } catch (e) {}
                return true;
            }
            currentEl.click();
            return true;
        },
        bindHover: function () {
            document.addEventListener('mouseover', function (e) {
                var target = e.target;
                while (target && target !== document.body) {
                    if (target.classList && target.classList.contains('focusable')) {
                        if (getScopeRoot().contains(target)) {
                            focusElement(target, true);
                        }
                        break;
                    }
                    target = target.parentNode;
                }
            });
        }
    };

    global.FocusManager = FocusManager;
})(window);
