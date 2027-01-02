// Zoomable H3 aperture-7 hierarchical red population density hex map for Thrissur.
// 3 nested H3 resolutions (Res 7 -> Res 8 -> Res 9): each parent subdivides into 7 rotated children on zoom.
// Pure Canvas2D, DPR-aware, viewport-culled, light/dark reactive, reduced-motion safe.
(function () {
    'use strict';

    var container = document.getElementById('thrissur-hex-map');
    if (!container) return;

    var canvas = container.querySelector('.hex-map-canvas');
    var captionEl = container.querySelector('.hex-map-caption');
    var modeBtns = container.querySelectorAll('.hex-map-btn[data-mode]');
    var zoomInBtn = container.querySelector('.hex-map-zoom-in');
    var zoomOutBtn = container.querySelector('.hex-map-zoom-out');
    var resetBtn = container.querySelector('.hex-map-reset');
    if (!canvas || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var scriptEl = document.currentScript;
    var dataUrl = (scriptEl && scriptEl.src)
        ? new URL('thrissur-hex.json?v=2', scriptEl.src).toString()
        : (container.getAttribute('data-src') || '/js/thrissur-hex.json');
    var defaultCaption = captionEl ? captionEl.textContent.trim() : '';
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var SQRT7 = Math.sqrt(7);
    var SQRT3 = Math.sqrt(3);
    var H3_ROT = Math.asin(Math.sqrt(3 / 28)); // 19.1066 deg per H3 aperture-7 resolution

    var data = null;
    var mode = 'radial';
    var animStart = 0;
    var animDuration = 2400;
    var animDone = false;
    var rafId = 0;
    var hasEntered = false;
    var hoverCell = null;

    // Camera state (world coords 0..w, 0..h)
    var cam = { z: 1, x: 300, y: 225 };
    var targetCam = { z: 1, x: 300, y: 225 };
    var camAnimating = false;
    var MIN_Z = 1.0;
    var MAX_Z = 6.5;

    // Precomputed H3 levels
    var L0 = []; // {x, y, v, wid, distNorm, jitter}
    var L1 = []; // {x, y, v, wid, distNorm, jitter}
    var L2 = []; // {x, y, v, wid}
    var R0 = 11, R1 = 4.2, R2 = 1.6;
    var ANG0 = 0, ANG1 = H3_ROT, ANG2 = H3_ROT * 2;

    // Precomputed rotated unit hexagon vertices for each H3 orientation
    function makeHexVerts(ang) {
        var c = [], s = [];
        for (var k = 0; k < 6; k++) {
            var a = ang + (Math.PI / 3) * k;
            c.push(Math.cos(a));
            s.push(-Math.sin(a)); // canvas Y down matches Python m_to_c
        }
        return { c: c, s: s };
    }
    var V0 = makeHexVerts(ANG0);
    var V1 = makeHexVerts(ANG1);
    var V2 = makeHexVerts(ANG2);

    function childOffset(parentR, parentAng, slot) {
        if (slot === 0) return [0, 0];
        var childR = parentR / SQRT7;
        var childAng = parentAng + H3_ROT;
        var dist = SQRT3 * childR;
        var a = childAng + Math.PI / 6 + (slot - 1) * (Math.PI / 3);
        return [dist * Math.cos(a), -dist * Math.sin(a)];
    }

    function isDark() {
        return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    // Refined archival terracotta-to-oxblood red ramp (echoing Booklet p. 208 & p. 320)
    var LIGHT_STOPS = [
        [244, 231, 225], // #f4e7e1 pale warm blush
        [230, 179, 161], // #e6b3a1 soft terracotta
        [209, 107, 82],  // #d16b52 vermilion
        [164, 43, 36],   // #a42b24 deep crimson
        [88, 14, 17]     // #580e11 dark oxblood
    ];
    var DARK_STOPS = [
        [46, 28, 25],    // #2e1c19 deep umber-red
        [98, 34, 28],    // #62221c dark garnet
        [162, 49, 38],   // #a23126 rich vermilion
        [218, 100, 77],  // #da644d bright terracotta
        [244, 184, 166]  // #f4b8a6 luminous coral-ivory
    ];

    function palette() {
        if (isDark()) {
            return {
                bg: '#191815',
                ring5km: 'rgba(218, 165, 152, 0.36)',
                swarajStroke: '#f4e7e1',
                swarajFill: '#191815',
                label: '#a6a197',
                hudBg: 'rgba(25, 24, 21, 0.84)',
                hudStroke: 'rgba(166, 161, 151, 0.18)',
                parentOutline: 'rgba(244, 184, 166, 0.22)',
                wardStroke: 'rgba(244, 231, 225, 0.78)',
                hexStroke: '#f4e7e1',
                stops: DARK_STOPS
            };
        }
        return {
            bg: '#efeee9',
            ring5km: 'rgba(128, 52, 44, 0.42)',
            swarajStroke: '#580e11',
            swarajFill: '#efeee9',
            label: '#6b6861',
            hudBg: 'rgba(239, 238, 233, 0.86)',
            hudStroke: 'rgba(107, 104, 97, 0.16)',
            parentOutline: 'rgba(88, 14, 17, 0.24)',
            wardStroke: 'rgba(88, 14, 17, 0.74)',
            hexStroke: '#3a080a',
            stops: LIGHT_STOPS
        };
    }

    function redColor(v, pal, alpha) {
        var t = Math.max(0, Math.min(1, v / 99));
        var stops = pal.stops;
        var scaled = t * (stops.length - 1);
        var idx = Math.min(stops.length - 2, Math.floor(scaled));
        var frac = scaled - idx;
        var a = stops[idx];
        var b = stops[idx + 1];
        var r = Math.round(a[0] + frac * (b[0] - a[0]));
        var g = Math.round(a[1] + frac * (b[1] - a[1]));
        var bl = Math.round(a[2] + frac * (b[2] - a[2]));
        if (alpha >= 0.999) return 'rgb(' + r + ',' + g + ',' + bl + ')';
        return 'rgba(' + r + ',' + g + ',' + bl + ',' + alpha.toFixed(3) + ')';
    }

    function traceHex(cx, cy, rad, verts) {
        ctx.beginPath();
        ctx.moveTo(cx + rad * verts.c[0], cy + rad * verts.s[0]);
        for (var i = 1; i < 6; i++) {
            ctx.lineTo(cx + rad * verts.c[i], cy + rad * verts.s[i]);
        }
        ctx.closePath();
    }

    function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    function clampCam(c) {
        if (!data) return;
        c.z = Math.max(MIN_Z, Math.min(MAX_Z, c.z));
        var halfW = (data.w / 2) / c.z;
        var halfH = (data.h / 2) / c.z;
        if (c.z <= 1.001) {
            c.x = data.w / 2;
            c.y = data.h / 2;
        } else {
            c.x = Math.max(halfW, Math.min(data.w - halfW, c.x));
            c.y = Math.max(halfH, Math.min(data.h - halfH, c.y));
        }
    }

    function screenToWorld(clientX, clientY) {
        var rect = canvas.getBoundingClientRect();
        var sx = ((clientX - rect.left) / rect.width) * data.w;
        var sy = ((clientY - rect.top) / rect.height) * data.h;
        var wx = cam.x + (sx - data.w / 2) / cam.z;
        var wy = cam.y + (sy - data.h / 2) / cam.z;
        return [wx, wy];
    }

    function resizeCanvas() {
        if (!data) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        var rect = canvas.getBoundingClientRect();
        var cssW = rect.width || data.w;
        var cssH = cssW * (data.h / data.w);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
    }

    function formatNum(n) {
        return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    function densityBand(v) {
        if (v >= 72) return 'high local density';
        if (v >= 42) return 'moderate local density';
        return 'low local density';
    }

    function currentH3Res(z) {
        if (z < 1.65) return 7;
        if (z < 3.35) return 8;
        return 9;
    }

    function drawLayer(cells, rad, verts, alphaMul, scaleMul, minX, maxX, minY, maxY, pal, progress, outlineOnly, hoverWard) {
        var gutter = Math.max(0.14, 0.42 / cam.z);
        var drawR = Math.max(0.3, (rad - gutter) * scaleMul);
        var invZ = 1 / cam.z;

        if (outlineOnly) {
            ctx.strokeStyle = pal.parentOutline;
            ctx.lineWidth = 0.7 * invZ;
        }

        for (var i = 0; i < cells.length; i++) {
            var c = cells[i];
            if (c.x + rad < minX || c.x - rad > maxX || c.y + rad < minY || c.y - rad > maxY) continue;

            var localP = 1;
            if (!reducedMotion && !animDone) {
                var order = (mode === 'radial') ? (c.distNorm || 0) : (1 - c.v / 99);
                var startT = order * 0.65 + (c.jitter || 0);
                localP = (progress - startT) / 0.30;
                if (localP <= 0) continue;
                if (localP > 1) localP = 1;
                localP = easeOutCubic(localP);
            }

            var rNow = outlineOnly ? (rad - gutter * 0.5) : drawR * (0.4 + 0.6 * localP);
            traceHex(c.x, c.y, rNow, verts);

            if (outlineOnly) {
                ctx.save();
                ctx.globalAlpha = alphaMul * localP;
                ctx.stroke();
                ctx.restore();
            } else {
                var a = alphaMul * localP;
                if (hoverWard !== null && c.wid !== hoverWard) a *= 0.38;
                ctx.fillStyle = redColor(c.v, pal, a);
                ctx.fill();
            }
        }
    }

    function drawFrame(now) {
        if (!data) return;

        // Smooth camera interpolation when zooming via buttons or double-click
        if (camAnimating) {
            cam.z += (targetCam.z - cam.z) * 0.18;
            cam.x += (targetCam.x - cam.x) * 0.18;
            cam.y += (targetCam.y - cam.y) * 0.18;
            clampCam(cam);
            if (Math.abs(targetCam.z - cam.z) < 0.006 && Math.abs(targetCam.x - cam.x) < 0.15 && Math.abs(targetCam.y - cam.y) < 0.15) {
                cam.z = targetCam.z; cam.x = targetCam.x; cam.y = targetCam.y;
                camAnimating = false;
            }
        }

        var pal = palette();
        var w = data.w;
        var h = data.h;
        var sx = data.c[0];
        var sy = data.c[1];

        ctx.save();
        ctx.scale(canvas.width / w, canvas.height / h);

        // Background ground
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        var elapsed = (reducedMotion || animDone) ? animDuration : Math.max(0, now - animStart);
        var progress = Math.min(1, elapsed / animDuration);

        // World camera transform
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(cam.z, cam.z);
        ctx.translate(-cam.x, -cam.y);

        // Viewport bounds in world coordinates (for fast frustum culling)
        var halfW = (w / 2) / cam.z + R0 * 2;
        var halfH = (h / 2) / cam.z + R0 * 2;
        var minX = cam.x - halfW, maxX = cam.x + halfW;
        var minY = cam.y - halfH, maxY = cam.y + halfH;

        var z = cam.z;
        var hoverWard = hoverCell ? hoverCell.wid : null;

        // Hierarchical H3 aperture-7 subdivision blend factors:
        // t01: 0 at z<=1.35 -> 1 at z>=2.15 (Res 7 -> Res 8)
        // t12: 0 at z<=2.95 -> 1 at z>=4.05 (Res 8 -> Res 9)
        var t01 = Math.max(0, Math.min(1, (z - 1.35) / 0.80));
        var t12 = Math.max(0, Math.min(1, (z - 2.95) / 1.10));

        // 1. L0 (H3 Res 7) — fills at 1x, dissolves into subtle parent hex outline as L1 children emerge inside
        if (t01 < 1) {
            drawLayer(L0, R0, V0, 1 - t01 * 0.85, 1, minX, maxX, minY, maxY, pal, progress, false, hoverWard);
        }
        if (t01 > 0.05 && t12 < 0.85) {
            var p0OutAlpha = Math.sin(Math.min(1, t01) * Math.PI * 0.5) * (1 - t12);
            drawLayer(L0, R0, V0, p0OutAlpha, 1, minX, maxX, minY, maxY, pal, progress, true, null);
        }

        // 2. L1 (H3 Res 8) — 7 rotated child hexes bloom inside each L0 parent!
        if (t01 > 0 && t12 < 1) {
            var e01 = easeOutCubic(t01);
            var l1Alpha = e01 * (1 - t12 * 0.88);
            var l1Scale = 0.65 + 0.35 * e01;
            drawLayer(L1, R1, V1, l1Alpha, l1Scale, minX, maxX, minY, maxY, pal, progress, false, hoverWard);
        }
        if (t12 > 0.05) {
            var p1OutAlpha = Math.min(1, t12 * 1.2);
            drawLayer(L1, R1, V1, p1OutAlpha, 1, minX, maxX, minY, maxY, pal, progress, true, null);
        }

        // 3. L2 (H3 Res 9) — 7 rotated grandchild hexes bloom inside each L1 cell!
        if (t12 > 0) {
            var e12 = easeOutCubic(t12);
            var l2Scale = 0.65 + 0.35 * e12;
            drawLayer(L2, R2, V2, e12, l2Scale, minX, maxX, minY, maxY, pal, progress, false, hoverWard);
        }

        // 5 km containment ring
        var ringP = (reducedMotion || animDone) ? 1 : Math.max(0, Math.min(1, (progress - 0.40) / 0.50));
        if (ringP > 0) {
            var ringEased = easeOutCubic(ringP);
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([4 / cam.z, 4 / cam.z]);
            ctx.strokeStyle = pal.ring5km;
            ctx.lineWidth = 0.9 / cam.z;
            ctx.arc(sx, sy, data.r5, -Math.PI * 0.72, -Math.PI * 0.72 + Math.PI * 2 * ringEased);
            ctx.stroke();
            ctx.restore();

            if (ringP > 0.7 && cam.z < 2.4) {
                ctx.save();
                ctx.globalAlpha = Math.min(1, (ringP - 0.7) / 0.3) * Math.max(0, 1 - (cam.z - 1.5) / 0.9);
                ctx.fillStyle = pal.label;
                ctx.font = 'italic ' + (9.5 / cam.z) + 'px "EB Garamond", Georgia, serif';
                ctx.textAlign = 'left';
                ctx.fillText('5 km radius', sx - data.r5 * 0.64, sy - data.r5 * 0.79);
                ctx.restore();
            }
        }

        // Swaraj Round hollow maidan marker
        var coreP = (reducedMotion || animDone) ? 1 : Math.min(1, progress / 0.25);
        if (coreP > 0) {
            ctx.save();
            ctx.globalAlpha = easeOutCubic(coreP);
            ctx.beginPath();
            ctx.arc(sx, sy, 6.2 / Math.pow(cam.z, 0.55), 0, Math.PI * 2);
            ctx.fillStyle = pal.swarajFill;
            ctx.fill();
            ctx.lineWidth = 1.1 / cam.z;
            ctx.strokeStyle = pal.swarajStroke;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sx, sy, 1.5 / Math.pow(cam.z, 0.55), 0, Math.PI * 2);
            ctx.fillStyle = pal.swarajStroke;
            ctx.fill();
            ctx.restore();
        }

        // Hovered ward polygon & hex highlight
        if (hoverCell && data.wards[String(hoverCell.wid)]) {
            var wardObj = data.wards[String(hoverCell.wid)];
            ctx.save();
            ctx.strokeStyle = pal.wardStroke;
            ctx.lineWidth = 1.0 / cam.z;
            for (var r = 0; r < wardObj.g.length; r++) {
                var ring = wardObj.g[r];
                if (ring.length < 6) continue;
                ctx.beginPath();
                ctx.moveTo(ring[0], ring[1]);
                for (var p = 2; p < ring.length; p += 2) {
                    ctx.lineTo(ring[p], ring[p + 1]);
                }
                ctx.closePath();
                ctx.stroke();
            }
            traceHex(hoverCell.x, hoverCell.y, hoverCell.r, hoverCell.verts);
            ctx.strokeStyle = pal.hexStroke;
            ctx.lineWidth = 1.35 / cam.z;
            ctx.stroke();
            ctx.restore();
        }

        ctx.restore(); // end world camera transform

        // Fixed screen-space cartographic HUD (H3 resolution badge, red legend, dynamic scale bar, N arrow)
        var uiAlpha = (reducedMotion || animDone) ? 1 : Math.max(0, Math.min(1, (progress - 0.45) / 0.35));
        if (uiAlpha > 0) {
            ctx.save();
            ctx.globalAlpha = uiAlpha;

            // Subtle sharp-cornered paper backing plates fade in when zoomed in so HUD stays crisp over dense red cells
            var plateAlpha = Math.max(0, Math.min(1, (cam.z - 1.12) / 0.45));
            function drawHudPlate(px, py, pw, ph) {
                if (plateAlpha <= 0.01) return;
                ctx.save();
                ctx.globalAlpha = uiAlpha * plateAlpha;
                ctx.fillStyle = pal.hudBg;
                ctx.fillRect(px, py, pw, ph);
                ctx.strokeStyle = pal.hudStroke;
                ctx.lineWidth = 0.6;
                ctx.strokeRect(px + 0.3, py + 0.3, pw - 0.6, ph - 0.6);
                ctx.restore();
            }

            // Top-left live H3 resolution + zoom readout
            var res = currentH3Res(cam.z);
            var cellM = res === 7 ? '330 m' : (res === 8 ? '125 m' : '47 m');
            var badgeText = 'H3 Res ' + res + ' (' + cellM + ') · ' + cam.z.toFixed(1) + '×';
            ctx.font = 'italic 9.5px "EB Garamond", Georgia, serif';
            var badgeW = ctx.measureText(badgeText).width;
            drawHudPlate(9, 8, badgeW + 10, 17);
            ctx.fillStyle = pal.label;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(badgeText, 14, 12);

            // Bottom-left red tonal hex legend
            var lx = 16;
            var ly = h - 18;
            var swX = lx + 25;
            var steps = [8, 28, 50, 74, 96];
            var highX = swX + steps.length * 11 + 4;
            var highW = ctx.measureText('High').width;
            drawHudPlate(lx - 6, ly - 9, (highX + highW) - (lx - 6) + 6, 18);
            ctx.fillStyle = pal.label;
            ctx.textBaseline = 'middle';
            ctx.fillText('Low', lx, ly);
            for (var s = 0; s < steps.length; s++) {
                traceHex(swX + s * 11, ly, 4.1, V0);
                ctx.fillStyle = redColor(steps[s], pal, 1);
                ctx.fill();
            }
            ctx.fillStyle = pal.label;
            ctx.fillText('High', highX, ly);

            // Dynamic graphic scale bar + North mark
            var kmStep = cam.z >= 3.5 ? 0.5 : (cam.z >= 1.8 ? 1 : 2);
            var barLen = (data.r5 / 5) * kmStep * cam.z;
            var bx1 = w - 40;
            var bx0 = bx1 - barLen;
            var by = h - 18;
            var nx = w - 18;
            var ny = h - 18;
            drawHudPlate(bx0 - 7, ny - 21, (nx + 9) - (bx0 - 7), 29);
            ctx.strokeStyle = pal.label;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(bx0, by - 3);
            ctx.lineTo(bx0, by + 1);
            ctx.lineTo(bx1, by + 1);
            ctx.lineTo(bx1, by - 3);
            ctx.stroke();
            ctx.fillStyle = pal.label;
            ctx.textAlign = 'center';
            ctx.font = '10px "EB Garamond", Georgia, serif';
            ctx.fillText(kmStep < 1 ? '500 m' : (kmStep + ' km'), (bx0 + bx1) / 2, by - 7);

            // North mark
            ctx.beginPath();
            ctx.moveTo(nx, ny + 4);
            ctx.lineTo(nx, ny - 7);
            ctx.lineTo(nx - 2.5, ny - 3.5);
            ctx.moveTo(nx, ny - 7);
            ctx.lineTo(nx + 2.5, ny - 3.5);
            ctx.stroke();
            ctx.font = '9px "EB Garamond", Georgia, serif';
            ctx.fillText('N', nx, ny - 13);

            ctx.restore();
        }

        ctx.restore();

        var keepRunning = (!reducedMotion && !animDone) || camAnimating;
        if (!reducedMotion && !animDone && progress >= 1) {
            animDone = true;
            keepRunning = camAnimating;
        }
        if (keepRunning) {
            rafId = requestAnimationFrame(drawFrame);
        } else {
            rafId = 0;
        }
    }

    function scheduleDraw() {
        if (!rafId) rafId = requestAnimationFrame(drawFrame);
    }

    function startAnimation(nextMode) {
        mode = nextMode || mode;
        for (var i = 0; i < modeBtns.length; i++) {
            var btn = modeBtns[i];
            var active = btn.getAttribute('data-mode') === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
        if (reducedMotion) {
            animDone = true;
            scheduleDraw();
            return;
        }
        animDone = false;
        animStart = performance.now();
        scheduleDraw();
    }

    function animateZoomTo(nextZ, focusX, focusY) {
        if (!data) return;
        targetCam.z = Math.max(MIN_Z, Math.min(MAX_Z, nextZ));
        if (focusX !== undefined && focusY !== undefined) {
            targetCam.x = focusX;
            targetCam.y = focusY;
        } else {
            targetCam.x = cam.x;
            targetCam.y = cam.y;
        }
        clampCam(targetCam);
        if (reducedMotion) {
            cam.z = targetCam.z; cam.x = targetCam.x; cam.y = targetCam.y;
            camAnimating = false;
        } else {
            camAnimating = true;
        }
        updateCursor();
        scheduleDraw();
    }

    function updateCursor() {
        canvas.style.cursor = cam.z > 1.04 ? 'grab' : 'crosshair';
    }

    function pickCell(clientX, clientY) {
        if (!data) return null;
        var pt = screenToWorld(clientX, clientY);
        var wx = pt[0], wy = pt[1];
        var res = currentH3Res(cam.z);
        var arr = res === 7 ? L0 : (res === 8 ? L1 : L2);
        var r = res === 7 ? R0 : (res === 8 ? R1 : R2);
        var verts = res === 7 ? V0 : (res === 8 ? V1 : V2);
        var hitR2 = (r * 1.15) * (r * 1.15);
        var best = null;
        var bestD2 = hitR2;
        for (var i = 0; i < arr.length; i++) {
            var c = arr[i];
            var dx = wx - c.x;
            var dy = wy - c.y;
            var d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
                bestD2 = d2;
                best = { x: c.x, y: c.y, v: c.v, wid: c.wid, r: r, verts: verts, res: res };
            }
        }
        return best;
    }

    function updateHover(next) {
        var same = (!hoverCell && !next) || (hoverCell && next && hoverCell.x === next.x && hoverCell.y === next.y && hoverCell.res === next.res);
        if (same) return;
        hoverCell = next;
        if (captionEl) {
            if (hoverCell && data.wards[String(hoverCell.wid)]) {
                var w = data.wards[String(hoverCell.wid)];
                captionEl.textContent =
                    'Ward ' + hoverCell.wid + ' (H3 Res ' + hoverCell.res + ') — ' +
                    formatNum(w.p) + ' residents · ' +
                    formatNum(w.d) + ' / km² · ' +
                    densityBand(hoverCell.v) + '.';
            } else {
                captionEl.textContent = defaultCaption;
            }
        }
        scheduleDraw();
    }

    // Wheel zoom smoothly toward cursor (lets normal page scroll pass through when already zoomed out at 1x)
    canvas.addEventListener('wheel', function (e) {
        if (!data) return;
        var zoomingIn = e.deltaY < 0;
        if (!zoomingIn && cam.z <= 1.005) return; // release scroll back to the page at 1x!
        e.preventDefault();
        camAnimating = false;
        var before = screenToWorld(e.clientX, e.clientY);
        var factor = Math.exp(-e.deltaY * 0.0022);
        var nextZ = Math.max(MIN_Z, Math.min(MAX_Z, cam.z * factor));
        var rect = canvas.getBoundingClientRect();
        var sx = ((e.clientX - rect.left) / rect.width) * data.w;
        var sy = ((e.clientY - rect.top) / rect.height) * data.h;
        cam.z = nextZ;
        cam.x = before[0] - (sx - data.w / 2) / cam.z;
        cam.y = before[1] - (sy - data.h / 2) / cam.z;
        clampCam(cam);
        updateCursor();
        scheduleDraw();
    }, { passive: false });

    // Drag to pan when zoomed in
    var drag = null;
    canvas.addEventListener('pointerdown', function (e) {
        if (!data || cam.z <= 1.04) return;
        camAnimating = false;
        drag = { startX: e.clientX, startY: e.clientY, camX: cam.x, camY: cam.y, moved: false };
        canvas.style.cursor = 'grabbing';
        if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', function (e) {
        if (!data) return;
        if (drag) {
            var rect = canvas.getBoundingClientRect();
            var dxW = ((e.clientX - drag.startX) / rect.width) * data.w / cam.z;
            var dyW = ((e.clientY - drag.startY) / rect.height) * data.h / cam.z;
            if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
            cam.x = drag.camX - dxW;
            cam.y = drag.camY - dyW;
            clampCam(cam);
            scheduleDraw();
            return;
        }
        updateHover(pickCell(e.clientX, e.clientY));
    });

    function endDrag() {
        if (!drag) return;
        drag = null;
        updateCursor();
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', function () {
        if (!drag) updateHover(null);
    });

    // Double-click zooms straight into next H3 level centered on the clicked neighbourhood
    canvas.addEventListener('dblclick', function (e) {
        if (!data) return;
        var pt = screenToWorld(e.clientX, e.clientY);
        var nextZ = cam.z < 1.9 ? 2.45 : (cam.z < 3.8 ? 4.75 : 1.0);
        if (nextZ === 1.0) animateZoomTo(1.0, data.w / 2, data.h / 2);
        else animateZoomTo(nextZ, pt[0], pt[1]);
    });

    // Quiet serif controls: Radial / By density / - / + / Reset
    for (var b = 0; b < modeBtns.length; b++) {
        (function (btn) {
            btn.addEventListener('click', function () {
                startAnimation(btn.getAttribute('data-mode'));
            });
        })(modeBtns[b]);
    }
    if (zoomInBtn) {
        zoomInBtn.addEventListener('click', function () {
            var nextZ = cam.z < 1.8 ? 2.45 : (cam.z < 3.7 ? 4.75 : MAX_Z);
            animateZoomTo(nextZ, cam.z <= 1.05 ? data.c[0] : cam.x, cam.z <= 1.05 ? data.c[1] : cam.y);
        });
    }
    if (zoomOutBtn) {
        zoomOutBtn.addEventListener('click', function () {
            var nextZ = cam.z > 3.6 ? 2.45 : 1.0;
            animateZoomTo(nextZ, nextZ === 1.0 ? data.w / 2 : cam.x, nextZ === 1.0 ? data.h / 2 : cam.y);
        });
    }
    if (resetBtn) {
        resetBtn.addEventListener('click', function () {
            animateZoomTo(1.0, data.w / 2, data.h / 2);
        });
    }

    window.addEventListener('resize', function () {
        if (!data) return;
        resizeCanvas();
        scheduleDraw();
    });

    if (window.MutationObserver) {
        new MutationObserver(function () {
            if (data) scheduleDraw();
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    function initWithData(json) {
        data = json;
        R0 = data.r0;
        R1 = R0 / SQRT7;
        R2 = R1 / SQRT7;
        cam.x = targetCam.x = data.w / 2;
        cam.y = targetCam.y = data.h / 2;

        var sx = data.c[0];
        var sy = data.c[1];
        var maxDist = 1;

        // Unpack L0 [x, y, v, wid]
        L0 = [];
        for (var i = 0; i < data.l0.length; i += 4) {
            var x0 = data.l0[i], y0 = data.l0[i + 1], v0 = data.l0[i + 2], w0 = data.l0[i + 3];
            var d0 = Math.hypot(x0 - sx, y0 - sy);
            if (d0 > maxDist) maxDist = d0;
            var h0 = Math.sin(x0 * 12.9898 + y0 * 78.233) * 43758.5453;
            L0.push({ x: x0, y: y0, v: v0, wid: w0, d: d0, jitter: (h0 - Math.floor(h0)) * 0.055 });
        }
        for (var k0 = 0; k0 < L0.length; k0++) L0[k0].distNorm = L0[k0].d / maxDist;

        // Unpack L1 [p0, slot, v, wid] via exact H3 aperture-7 child offsets
        var offs01 = [];
        for (var s1 = 0; s1 < 7; s1++) offs01.push(childOffset(R0, ANG0, s1));
        L1 = [];
        for (var j = 0; j < data.l1.length; j += 4) {
            var p0 = L0[data.l1[j]];
            var off1 = offs01[data.l1[j + 1]];
            var x1 = p0.x + off1[0], y1 = p0.y + off1[1];
            var d1 = Math.hypot(x1 - sx, y1 - sy);
            var h1 = Math.sin(x1 * 12.9898 + y1 * 78.233) * 43758.5453;
            L1.push({ x: x1, y: y1, v: data.l1[j + 2], wid: data.l1[j + 3], distNorm: Math.min(1, d1 / maxDist), jitter: (h1 - Math.floor(h1)) * 0.055 });
        }

        // Unpack L2 [p1, slot, v] via exact H3 aperture-7 grandchild offsets
        var offs12 = [];
        for (var s2 = 0; s2 < 7; s2++) offs12.push(childOffset(R1, ANG1, s2));
        L2 = [];
        for (var m = 0; m < data.l2.length; m += 3) {
            var p1 = L1[data.l2[m]];
            var off2 = offs12[data.l2[m + 1]];
            L2.push({ x: p1.x + off2[0], y: p1.y + off2[1], v: data.l2[m + 2], wid: p1.wid });
        }

        resizeCanvas();
        if ('IntersectionObserver' in window && !reducedMotion) {
            var io = new IntersectionObserver(function (entries) {
                for (var e = 0; e < entries.length; e++) {
                    if (entries[e].isIntersecting && !hasEntered) {
                        hasEntered = true;
                        io.disconnect();
                        startAnimation('radial');
                        break;
                    }
                }
            }, { threshold: 0.2 });
            io.observe(container);
            drawFrame(0);
        } else {
            hasEntered = true;
            startAnimation('radial');
        }
    }

    fetch(dataUrl)
        .then(function (r) { return r.json(); })
        .then(initWithData)
        .catch(function () {});
})();
