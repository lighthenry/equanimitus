// Monochrome animated building-weighted population density hex map for Thrissur.
// Pure Canvas2D, DPR-aware, zero external dependencies, light/dark reactive, reduced-motion safe.
(function () {
    'use strict';

    var container = document.getElementById('thrissur-hex-map');
    if (!container) return;

    var canvas = container.querySelector('.hex-map-canvas');
    var captionEl = container.querySelector('.hex-map-caption');
    var modeBtns = container.querySelectorAll('.hex-map-btn');
    if (!canvas || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var scriptEl = document.currentScript;
    var dataUrl = (scriptEl && scriptEl.src)
        ? new URL('thrissur-hex.json?v=1', scriptEl.src).toString()
        : (container.getAttribute('data-src') || '/js/thrissur-hex.json');
    var defaultCaption = captionEl ? captionEl.textContent.trim() : '';
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var data = null;
    var mode = 'radial'; // 'radial' | 'density'
    var animStart = 0;
    var animDuration = 2800;
    var animDone = false;
    var rafId = 0;
    var hasEntered = false;
    var hoverHex = null;
    var maxDist = 1;
    var hexMeta = []; // precomputed per-hex {x, y, v, wid, distNorm, jitter}

    // Flat-top hexagon unit vertices
    var HEX_COS = [];
    var HEX_SIN = [];
    for (var k = 0; k < 6; k++) {
        var ang = (Math.PI / 3) * k;
        HEX_COS.push(Math.cos(ang));
        HEX_SIN.push(Math.sin(ang));
    }

    function isDark() {
        return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    function palette() {
        if (isDark()) {
            return {
                bg: '#191815',
                ring5km: 'rgba(176, 171, 160, 0.42)',
                swarajStroke: '#f0ece3',
                swarajFill: '#191815',
                label: '#a6a197',
                wardStroke: 'rgba(240, 236, 227, 0.72)',
                hexStroke: '#f2eee6',
                lowRgb: [42, 40, 36],
                highRgb: [238, 234, 225]
            };
        }
        return {
            bg: '#efeee9',
            ring5km: 'rgba(110, 107, 100, 0.46)',
            swarajStroke: '#1f1e1b',
            swarajFill: '#efeee9',
            label: '#6b6861',
            wardStroke: 'rgba(25, 24, 21, 0.65)',
            hexStroke: '#141412',
            lowRgb: [228, 226, 219],
            highRgb: [22, 21, 19]
        };
    }

    function hexColor(v, pal, alpha) {
        var t = v / 99;
        var r = Math.round(pal.lowRgb[0] + t * (pal.highRgb[0] - pal.lowRgb[0]));
        var g = Math.round(pal.lowRgb[1] + t * (pal.highRgb[1] - pal.lowRgb[1]));
        var b = Math.round(pal.lowRgb[2] + t * (pal.highRgb[2] - pal.lowRgb[2]));
        if (alpha >= 0.999) return 'rgb(' + r + ',' + g + ',' + b + ')';
        return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
    }

    function drawHex(cx, cy, rad) {
        ctx.beginPath();
        ctx.moveTo(cx + rad * HEX_COS[0], cy + rad * HEX_SIN[0]);
        for (var i = 1; i < 6; i++) {
            ctx.lineTo(cx + rad * HEX_COS[i], cy + rad * HEX_SIN[i]);
        }
        ctx.closePath();
    }

    function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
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
        if (v >= 72) return 'high local building density';
        if (v >= 42) return 'moderate local building density';
        return 'low local building density';
    }

    function drawFrame(now) {
        if (!data) return;
        var pal = palette();
        var w = data.w;
        var h = data.h;
        var sx = data.c[0];
        var sy = data.c[1];
        var baseR = data.r - 0.36;

        ctx.save();
        var scaleX = canvas.width / w;
        var scaleY = canvas.height / h;
        ctx.scale(scaleX, scaleY);

        // Background plate
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        var elapsed = (reducedMotion || animDone) ? animDuration : Math.max(0, now - animStart);
        var progress = Math.min(1, elapsed / animDuration);

        // Draw hexagons
        var hoverWard = hoverHex ? hoverHex.wid : null;
        for (var i = 0; i < hexMeta.length; i++) {
            var hx = hexMeta[i];
            var order = (mode === 'radial') ? hx.distNorm : (1 - hx.v / 99);
            var startT = order * 0.66 + hx.jitter;
            var localP = (reducedMotion || animDone) ? 1 : (progress - startT) / 0.30;
            if (localP <= 0) continue;
            if (localP > 1) localP = 1;

            var eased = easeOutCubic(localP);
            var rad = baseR * (0.35 + 0.65 * eased);
            var alpha = eased;

            // Gentle dim of non-hovered wards when inspecting a specific ward
            if (hoverWard !== null && hx.wid !== hoverWard) {
                alpha *= 0.42;
            }

            drawHex(hx.x, hx.y, rad);
            ctx.fillStyle = hexColor(hx.v, pal, alpha);
            ctx.fill();
        }

        // 5 km containment ring (traces smoothly as the wave nears completion)
        var ringP = (reducedMotion || animDone) ? 1 : Math.max(0, Math.min(1, (progress - 0.42) / 0.50));
        if (ringP > 0) {
            var ringEased = easeOutCubic(ringP);
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = pal.ring5km;
            ctx.lineWidth = 0.9;
            ctx.arc(sx, sy, data.r5, -Math.PI * 0.72, -Math.PI * 0.72 + Math.PI * 2 * ringEased);
            ctx.stroke();
            ctx.restore();

            if (ringP > 0.7) {
                var lblAlpha = Math.min(1, (ringP - 0.7) / 0.3);
                ctx.save();
                ctx.globalAlpha = lblAlpha;
                ctx.fillStyle = pal.label;
                ctx.font = 'italic 9.5px "EB Garamond", Georgia, serif';
                ctx.textAlign = 'left';
                ctx.fillText('5 km radius', sx - data.r5 * 0.64, sy - data.r5 * 0.79);
                ctx.restore();
            }
        }

        // Swaraj Round marker at the hollow maidan core
        var coreP = (reducedMotion || animDone) ? 1 : Math.min(1, progress / 0.25);
        if (coreP > 0) {
            ctx.save();
            ctx.globalAlpha = easeOutCubic(coreP);
            ctx.beginPath();
            ctx.arc(sx, sy, 6.2, 0, Math.PI * 2);
            ctx.fillStyle = pal.swarajFill;
            ctx.fill();
            ctx.lineWidth = 1.1;
            ctx.strokeStyle = pal.swarajStroke;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
            ctx.fillStyle = pal.swarajStroke;
            ctx.fill();
            ctx.restore();
        }

        // Hovered ward outline + cell highlight (semantic zoom)
        if (hoverHex && data.wards[String(hoverHex.wid)]) {
            var wardObj = data.wards[String(hoverHex.wid)];
            ctx.save();
            ctx.strokeStyle = pal.wardStroke;
            ctx.lineWidth = 0.95;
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
            drawHex(hoverHex.x, hoverHex.y, baseR + 0.6);
            ctx.strokeStyle = pal.hexStroke;
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.restore();
        }

        // Engraved minimal legend (bottom-left) + scale / north arrow (bottom-right)
        var uiAlpha = (reducedMotion || animDone) ? 1 : Math.max(0, Math.min(1, (progress - 0.55) / 0.35));
        if (uiAlpha > 0) {
            ctx.save();
            ctx.globalAlpha = uiAlpha;

            // Legend swatches
            var lx = 18;
            var ly = h - 18;
            ctx.fillStyle = pal.label;
            ctx.font = 'italic 10px "EB Garamond", Georgia, serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText('Low', lx, ly);

            var swX = lx + 25;
            var steps = [10, 28, 46, 64, 82, 98];
            for (var s = 0; s < steps.length; s++) {
                drawHex(swX + s * 11, ly, 4.1);
                ctx.fillStyle = hexColor(steps[s], pal, 1);
                ctx.fill();
            }
            ctx.fillStyle = pal.label;
            ctx.fillText('High', swX + steps.length * 11 + 4, ly);

            // 2 km graphic scale bar (r5 is 5 km -> 2 km = r5 * 0.4)
            var barLen = data.r5 * 0.4;
            var bx1 = w - 42;
            var bx0 = bx1 - barLen;
            var by = h - 18;
            ctx.strokeStyle = pal.label;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(bx0, by - 3);
            ctx.lineTo(bx0, by + 1);
            ctx.lineTo(bx1, by + 1);
            ctx.lineTo(bx1, by - 3);
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.font = '10px "EB Garamond", Georgia, serif';
            ctx.fillText('2 km', (bx0 + bx1) / 2, by - 7);

            // Minimal north mark
            var nx = w - 20;
            var ny = h - 18;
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

        if (!reducedMotion && !animDone) {
            if (progress >= 1) {
                animDone = true;
                rafId = 0;
            } else {
                rafId = requestAnimationFrame(drawFrame);
            }
        }
    }

    function startAnimation(nextMode) {
        mode = nextMode || mode;
        for (var i = 0; i < modeBtns.length; i++) {
            var btn = modeBtns[i];
            var active = btn.getAttribute('data-mode') === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
        if (rafId) cancelAnimationFrame(rafId);
        if (reducedMotion) {
            animDone = true;
            drawFrame(performance.now());
            return;
        }
        animDone = false;
        animStart = performance.now();
        rafId = requestAnimationFrame(drawFrame);
    }

    function pickHex(clientX, clientY) {
        if (!data) return null;
        var rect = canvas.getBoundingClientRect();
        var mx = ((clientX - rect.left) / rect.width) * data.w;
        var my = ((clientY - rect.top) / rect.height) * data.h;
        var hitR2 = (data.r * 1.15) * (data.r * 1.15);
        var best = null;
        var bestD2 = hitR2;
        for (var i = 0; i < hexMeta.length; i++) {
            var hx = hexMeta[i];
            var dx = mx - hx.x;
            var dy = my - hx.y;
            var d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
                bestD2 = d2;
                best = hx;
            }
        }
        return best;
    }

    function updateHover(next) {
        if (hoverHex === next) return;
        hoverHex = next;
        if (captionEl) {
            if (hoverHex && data.wards[String(hoverHex.wid)]) {
                var w = data.wards[String(hoverHex.wid)];
                captionEl.textContent =
                    'Ward ' + hoverHex.wid + ' — ' +
                    formatNum(w.p) + ' residents · ' +
                    formatNum(w.d) + ' / km² · ' +
                    densityBand(hoverHex.v) + '.';
            } else {
                captionEl.textContent = defaultCaption;
            }
        }
        if (animDone || reducedMotion) {
            drawFrame(performance.now());
        }
    }

    canvas.addEventListener('pointermove', function (e) {
        if (!data) return;
        updateHover(pickHex(e.clientX, e.clientY));
    });

    canvas.addEventListener('pointerleave', function () {
        updateHover(null);
    });

    canvas.addEventListener('click', function (e) {
        if (!data) return;
        var picked = pickHex(e.clientX, e.clientY);
        updateHover(picked === hoverHex ? null : picked);
    });

    for (var b = 0; b < modeBtns.length; b++) {
        (function (btn) {
            btn.addEventListener('click', function () {
                startAnimation(btn.getAttribute('data-mode'));
            });
        })(modeBtns[b]);
    }

    window.addEventListener('resize', function () {
        if (!data) return;
        resizeCanvas();
        drawFrame(performance.now());
    });

    // React live when user toggles light / dark theme
    if (window.MutationObserver) {
        new MutationObserver(function () {
            if (data) drawFrame(performance.now());
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    function initWithData(json) {
        data = json;
        var sx = data.c[0];
        var sy = data.c[1];
        maxDist = 1;
        var dists = [];
        for (var i = 0; i < data.hexes.length; i++) {
            var h = data.hexes[i];
            var d = Math.hypot(h[0] - sx, h[1] - sy);
            if (d > maxDist) maxDist = d;
            dists.push(d);
        }
        hexMeta = [];
        for (var j = 0; j < data.hexes.length; j++) {
            var item = data.hexes[j];
            // Deterministic subtle micro-jitter so wave feels organic, never mechanical
            var hash = Math.sin(item[0] * 12.9898 + item[1] * 78.233) * 43758.5453;
            var frac = hash - Math.floor(hash);
            hexMeta.push({
                x: item[0],
                y: item[1],
                v: item[2],
                wid: item[3],
                distNorm: dists[j] / maxDist,
                jitter: frac * 0.055
            });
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
            // Draw empty framed plate immediately while awaiting scroll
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
