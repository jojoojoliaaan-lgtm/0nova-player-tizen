/* =====================================================
   0Nova Player — Compact Pure-JS QR Code SVG Generator
   Zero external dependencies (works offline on Samsung TV)
   Supports Byte mode, EC Level L, Versions 1..10
   ===================================================== */
(function (global) {
    'use strict';

    // GF(256) exp/log tables with primitive polynomial 0x11d
    var EXP = new Array(512);
    var LOG = new Array(256);
    (function initGF() {
        var x = 1;
        for (var i = 0; i < 255; i++) {
            EXP[i] = x;
            LOG[x] = i;
            x <<= 1;
            if (x & 0x100) x ^= 0x11d;
        }
        for (var j = 255; j < 512; j++) {
            EXP[j] = EXP[j - 255];
        }
    })();

    function gfMul(a, b) {
        if (a === 0 || b === 0) return 0;
        return EXP[LOG[a] + LOG[b]];
    }

    function rsGenPoly(ecLen) {
        var poly = [1];
        for (var i = 0; i < ecLen; i++) {
            var next = new Array(poly.length + 1);
            for (var k = 0; k < next.length; k++) next[k] = 0;
            for (var j = 0; j < poly.length; j++) {
                next[j] ^= poly[j];
                next[j + 1] ^= gfMul(poly[j], EXP[i]);
            }
            poly = next;
        }
        return poly;
    }

    function rsEncode(data, ecLen) {
        var gen = rsGenPoly(ecLen);
        var res = new Array(data.length + ecLen);
        var i;
        for (i = 0; i < data.length; i++) res[i] = data[i];
        for (i = data.length; i < res.length; i++) res[i] = 0;
        for (i = 0; i < data.length; i++) {
            var coef = res[i];
            if (coef !== 0) {
                for (var j = 0; j < gen.length; j++) {
                    res[i + j] ^= gfMul(gen[j], coef);
                }
            }
        }
        return res.slice(data.length);
    }

    // Version table for EC Level L: [totalDataBytes, ecBytesPerBlock, numBlocks, alignPositions]
    var VERSIONS = [
        null,
        { cap: 19,  ec: 7,  blocks: 1, align: [] },
        { cap: 34,  ec: 10, blocks: 1, align: [6, 18] },
        { cap: 55,  ec: 15, blocks: 1, align: [6, 22] },
        { cap: 80,  ec: 20, blocks: 1, align: [6, 26] },
        { cap: 108, ec: 26, blocks: 1, align: [6, 30] },
        { cap: 136, ec: 18, blocks: 2, align: [6, 34] },
        { cap: 156, ec: 20, blocks: 2, align: [6, 22, 38] },
        { cap: 194, ec: 24, blocks: 2, align: [6, 24, 42] },
        { cap: 232, ec: 30, blocks: 2, align: [6, 26, 46] },
        { cap: 274, ec: 18, blocks: 4, align: [6, 28, 50] }
    ];

    function utf8Bytes(str) {
        var bytes = [];
        for (var i = 0; i < str.length; i++) {
            var c = str.charCodeAt(i);
            if (c < 0x80) {
                bytes.push(c);
            } else if (c < 0x800) {
                bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
            } else {
                bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
            }
        }
        return bytes;
    }

    function pickVersion(byteLen) {
        for (var v = 1; v < VERSIONS.length; v++) {
            var headerBits = 4 + (v <= 9 ? 8 : 16);
            var maxBytes = Math.floor((VERSIONS[v].cap * 8 - headerBits) / 8);
            if (byteLen <= maxBytes) return v;
        }
        return -1;
    }

    function encodeBits(bytes, version) {
        var spec = VERSIONS[version];
        var bits = [];
        function push(val, len) {
            for (var i = len - 1; i >= 0; i--) {
                bits.push((val >> i) & 1);
            }
        }
        // Byte mode indicator 0100
        push(4, 4);
        push(bytes.length, version <= 9 ? 8 : 16);
        for (var i = 0; i < bytes.length; i++) push(bytes[i], 8);

        var maxBits = spec.cap * 8;
        var term = Math.min(4, maxBits - bits.length);
        for (var t = 0; t < term; t++) bits.push(0);
        while (bits.length % 8 !== 0) bits.push(0);

        var codewords = [];
        for (var b = 0; b < bits.length; b += 8) {
            var val = 0;
            for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
            codewords.push(val);
        }
        var pad = [0xec, 0x11];
        var pIdx = 0;
        while (codewords.length < spec.cap) {
            codewords.push(pad[pIdx % 2]);
            pIdx++;
        }

        // Split into equal or +1 blocks (versions 7..10 EC-L: exact split for 1,2,4 except v7: 78*2=156, v8: 97*2=194, v9: 116*2=232, v10: 68,68,69,69)
        var nBlocks = spec.blocks;
        var shortLen = Math.floor(spec.cap / nBlocks);
        var longCount = spec.cap % nBlocks;
        var dataBlocks = [];
        var ecBlocks = [];
        var offset = 0;
        for (var bl = 0; bl < nBlocks; bl++) {
            var len = shortLen + (bl >= nBlocks - longCount ? 1 : 0);
            var slice = codewords.slice(offset, offset + len);
            offset += len;
            dataBlocks.push(slice);
            ecBlocks.push(rsEncode(slice, spec.ec));
        }

        // Interleave data and EC codewords
        var finalBytes = [];
        var maxDataLen = shortLen + (longCount > 0 ? 1 : 0);
        for (var d = 0; d < maxDataLen; d++) {
            for (var db = 0; db < nBlocks; db++) {
                if (d < dataBlocks[db].length) finalBytes.push(dataBlocks[db][d]);
            }
        }
        for (var e = 0; e < spec.ec; e++) {
            for (var eb = 0; eb < nBlocks; eb++) {
                finalBytes.push(ecBlocks[eb][e]);
            }
        }
        return finalBytes;
    }

    function buildMatrix(version, dataBytes) {
        var size = version * 4 + 17;
        var mat = [];
        var res = [];
        for (var r = 0; r < size; r++) {
            mat.push(new Array(size));
            res.push(new Array(size));
            for (var c = 0; c < size; c++) {
                mat[r][c] = 0;
                res[r][c] = false;
            }
        }

        function setModule(r, c, val) {
            if (r < 0 || c < 0 || r >= size || c >= size) return;
            mat[r][c] = val ? 1 : 0;
            res[r][c] = true;
        }

        function placeFinder(top, left) {
            for (var dr = -1; dr <= 7; dr++) {
                for (var dc = -1; dc <= 7; dc++) {
                    var rr = top + dr;
                    var cc = left + dc;
                    if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
                    var on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) && (
                        dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
                        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
                    );
                    setModule(rr, cc, on);
                }
            }
        }

        placeFinder(0, 0);
        placeFinder(0, size - 7);
        placeFinder(size - 7, 0);

        // Alignment patterns
        var align = VERSIONS[version].align;
        for (var i = 0; i < align.length; i++) {
            for (var j = 0; j < align.length; j++) {
                var ar = align[i];
                var ac = align[j];
                if (res[ar][ac]) continue;
                for (var dr = -2; dr <= 2; dr++) {
                    for (var dc = -2; dc <= 2; dc++) {
                        var isOn = (Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
                        setModule(ar + dr, ac + dc, isOn);
                    }
                }
            }
        }

        // Timing patterns
        for (var t = 8; t < size - 8; t++) {
            if (!res[6][t]) setModule(6, t, t % 2 === 0);
            if (!res[t][6]) setModule(t, 6, t % 2 === 0);
        }

        // Dark module
        setModule(size - 8, 8, 1);

        // Reserve format info modules
        for (var f = 0; f < 9; f++) {
            if (f !== 6) {
                res[8][f] = true;
                res[f][8] = true;
            }
        }
        for (var f2 = 0; f2 < 8; f2++) {
            res[8][size - 1 - f2] = true;
            if (f2 < 7) res[size - 1 - f2][8] = true;
        }

        // Reserve version info for v >= 7
        if (version >= 7) {
            var vInfo = versionInfoBits(version);
            for (var vi = 0; vi < 18; vi++) {
                var bit = (vInfo >> vi) & 1;
                var a = Math.floor(vi / 3);
                var b = (vi % 3) + size - 11;
                setModule(a, b, bit);
                setModule(b, a, bit);
            }
        }

        // Convert bytes to bit array
        var dataBits = [];
        for (var bi = 0; bi < dataBytes.length; bi++) {
            for (var sh = 7; sh >= 0; sh--) {
                dataBits.push((dataBytes[bi] >> sh) & 1);
            }
        }

        // Zig-zag placement
        var idx = 0;
        var up = true;
        for (var col = size - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            for (var rowStep = 0; rowStep < size; rowStep++) {
                var row = up ? (size - 1 - rowStep) : rowStep;
                for (var side = 0; side < 2; side++) {
                    var cc = col - side;
                    if (!res[row][cc]) {
                        var db = idx < dataBits.length ? dataBits[idx++] : 0;
                        // Mask pattern 0: (r + c) % 2 == 0
                        mat[row][cc] = db ^ (((row + cc) % 2 === 0) ? 1 : 0);
                    }
                }
            }
            up = !up;
        }

        // Place format info for EC Level L (01) and Mask 0 (000) -> 0x77C4
        var fmt = 0x77C4;
        for (var k = 0; k < 15; k++) {
            var fbit = (fmt >> k) & 1;
            // Vertical
            if (k < 6) mat[k][8] = fbit;
            else if (k < 8) mat[k + 1][8] = fbit;
            else mat[size - 15 + k][8] = fbit;
            // Horizontal
            if (k < 8) mat[8][size - k - 1] = fbit;
            else if (k < 9) mat[8][15 - k] = fbit;
            else mat[8][15 - k - 1] = fbit;
        }

        return { size: size, modules: mat };
    }

    function versionInfoBits(version) {
        var d = version << 12;
        var rem = d;
        var poly = 0x1F25;
        for (var i = 17; i >= 12; i--) {
            if ((rem >> i) & 1) {
                rem ^= poly << (i - 12);
            }
        }
        return d | rem;
    }

    var QRGen = {
        toSVG: function (text, opts) {
            opts = opts || {};
            var bytes = utf8Bytes(String(text || '0Nova Player'));
            var version = pickVersion(bytes.length);
            if (version < 0) {
                bytes = bytes.slice(0, 120);
                version = pickVersion(bytes.length);
            }
            var dataBytes = encodeBits(bytes, version);
            var qr = buildMatrix(version, dataBytes);
            var quiet = opts.margin !== undefined ? opts.margin : 2;
            var total = qr.size + quiet * 2;
            var fg = opts.fg || '#0B0E14';
            var bg = opts.bg || '#FFFFFF';

            var paths = '';
            for (var r = 0; r < qr.size; r++) {
                for (var c = 0; c < qr.size; c++) {
                    if (qr.modules[r][c]) {
                        paths += 'M' + (c + quiet) + ',' + (r + quiet) + 'h1v1h-1z';
                    }
                }
            }
            return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">' +
                '<rect width="' + total + '" height="' + total + '" fill="' + bg + '"/>' +
                '<path d="' + paths + '" fill="' + fg + '"/>' +
                '</svg>';
        }
    };

    global.QRGen = QRGen;
})(window);
