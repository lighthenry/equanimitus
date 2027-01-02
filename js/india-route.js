// Interactive monochrome architectural route map of India (January 2025).
// Pure Canvas2D + accessible specimen plate viewer, zero dependencies, light/dark reactive.
(function () {
    'use strict';

    var root = document.getElementById('india-route-map');
    if (!root) return;

    var canvas = root.querySelector('.india-map-canvas');
    var replayBtn = root.querySelector('.india-map-replay');
    var stripEl = root.querySelector('.india-stop-strip');
    var plateEl = root.querySelector('.india-plate');
    var plateImg = root.querySelector('.india-plate-img');
    var plateCounter = root.querySelector('.india-plate-photos');
    var plateEyebrow = root.querySelector('.india-plate-eyebrow');
    var plateTitle = root.querySelector('.india-plate-title');
    var plateMeta = root.querySelector('.india-plate-meta');
    var plateNote = root.querySelector('.india-plate-note');
    var plateCount = root.querySelector('.india-plate-count');
    var prevBtn = root.querySelector('.india-plate-prev');
    var nextBtn = root.querySelector('.india-plate-next');
    if (!canvas || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var scriptEl = document.currentScript;
    var dataUrl = (scriptEl && scriptEl.src)
        ? new URL('india-route.json?v=1', scriptEl.src).toString()
        : '/js/india-route.json';
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var data = null;
    var activeIdx = 0;
    var activePhotoIdx = 0;
    var hoverIdx = -1;
    var animStart = 0;
    var animDuration = 2600;
    var animDone = false;
    var rafId = 0;
    var legs = []; // precomputed curved path segments

    function isDark() {
        return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    function palette() {
        if (isDark()) {
            return {
                bg: '#191815',
                grid: 'rgba(255, 255, 255, 0.035)',
                land: '#22211d',
                border: '#383630',
                heatInner: 'rgba(235, 230, 218, 0.22)',
                heatMid: 'rgba(235, 230, 218, 0.08)',
                heatOuter: 'rgba(235, 230, 218, 0)',
                route: 'rgba(230, 226, 217, 0.72)',
                pinFill: '#191815',
                pinStroke: '#d6d1c6',
                pinActiveFill: '#f0ece3',
                pinActiveStroke: '#f0ece3',
                pinText: '#141412',
                label: '#9b968c',
                labelActive: '#f2eee6'
            };
        }
        return {
            bg: '#efeee9',
            grid: 'rgba(30, 28, 24, 0.045)',
            land: '#f8f7f3',
            border: '#cdcac2',
            heatInner: 'rgba(28, 27, 24, 0.18)',
            heatMid: 'rgba(28, 27, 24, 0.065)',
            heatOuter: 'rgba(28, 27, 24, 0)',
            route: 'rgba(31, 30, 27, 0.72)',
            pinFill: '#f8f7f3',
            pinStroke: '#25231f',
            pinActiveFill: '#1f1e1b',
            pinActiveStroke: '#1f1e1b',
            pinText: '#f8f7f3',
            label: '#5c5952',
            labelActive: '#141412'
        };
    }

    function buildCurve(p0, p1, bend) {
        var mx = (p0.x + p1.x) / 2;
        var my = (p0.y + p1.y) / 2;
        var dx = p1.x - p0.x;
        var dy = p1.y - p0.y;
        var cx = mx - dy * bend;
        var cy = my + dx * bend;
        var pts = [];
        var steps = 28;
        for (var i = 0; i <= steps; i++) {
            var t = i / steps;
            var mt = 1 - t;
            pts.push([
                mt * mt * p0.x + 2 * mt * t * cx + t * t * p1.x,
                mt * mt * p0.y + 2 * mt * t * cy + t * t * p1.y
            ]);
        }
        return pts;
    }

    function easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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

    function drawFrame(now) {
        if (!data) return;
        var pal = palette();
        var w = data.w;
        var h = data.h;

        ctx.save();
        ctx.scale(canvas.width / w, canvas.height / h);

        // Archival ocean/paper ground
        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // Whisper-quiet lat/lon graticule hairlines
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 0.7;
        for (var gx = 75; gx < w; gx += 90) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
        }
        for (var gy = 75; gy < h; gy += 90) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
        }

        // Vector state polygons of India
        ctx.fillStyle = pal.land;
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 0.7;
        for (var r = 0; r < data.rings.length; r++) {
            var ring = data.rings[r];
            if (ring.length < 6) continue;
            ctx.beginPath();
            ctx.moveTo(ring[0], ring[1]);
            for (var p = 2; p < ring.length; p += 2) {
                ctx.lineTo(ring[p], ring[p + 1]);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        var elapsed = (reducedMotion || animDone) ? animDuration : Math.max(0, now - animStart);
        var progress = Math.min(1, elapsed / animDuration);
        var routeProgress = easeInOutCubic(progress);

        // Subtle monochrome GPS photo heatmap density halos (2,126 Jan 2025 photos)
        var heatAlpha = Math.min(1, progress / 0.45);
        if (heatAlpha > 0) {
            ctx.save();
            ctx.globalAlpha = heatAlpha;
            for (var hi = 0; hi < data.heat.length; hi++) {
                var hb = data.heat[hi];
                var rad = Math.min(34, 7 + Math.sqrt(hb[2]) * 1.15);
                var grad = ctx.createRadialGradient(hb[0], hb[1], 0, hb[0], hb[1], rad);
                grad.addColorStop(0, pal.heatInner);
                grad.addColorStop(0.55, pal.heatMid);
                grad.addColorStop(1, pal.heatOuter);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(hb[0], hb[1], rad, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        // Chronological route legs tracing smoothly from Stop 01 to Stop 10
        var totalLegs = legs.length;
        var scaled = routeProgress * totalLegs;
        ctx.save();
        ctx.strokeStyle = pal.route;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        for (var l = 0; l < totalLegs; l++) {
            var legP = Math.max(0, Math.min(1, scaled - l));
            if (legP <= 0) break;
            var pts = legs[l];
            var maxIdx = Math.max(1, Math.floor(legP * (pts.length - 1)));
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (var k = 1; k <= maxIdx; k++) {
                ctx.lineTo(pts[k][0], pts[k][1]);
            }
            ctx.stroke();
        }
        ctx.restore();

        // Clickable stop pins + non-overlapping engraved city labels
        for (var s = 0; s < data.stops.length; s++) {
            var st = data.stops[s];
            var revealAt = totalLegs > 0 ? (s / totalLegs) * 0.88 : 0;
            var pinP = (reducedMotion || animDone) ? 1 : Math.max(0, Math.min(1, (routeProgress - revealAt) / 0.14));
            if (pinP <= 0) continue;

            var isActive = (s === activeIdx);
            var isHover = (s === hoverIdx);

            ctx.save();
            ctx.globalAlpha = pinP;

            // Outer selection halo on active/hovered stop
            if (isActive || isHover) {
                ctx.beginPath();
                ctx.arc(st.x, st.y, isActive ? 11.5 : 9.5, 0, Math.PI * 2);
                ctx.strokeStyle = isActive ? pal.pinActiveStroke : pal.pinStroke;
                ctx.lineWidth = 0.85;
                ctx.stroke();
            }

            // Pin body
            var pinR = isActive ? 7.2 : (isHover ? 6.2 : 5.0);
            ctx.beginPath();
            ctx.arc(st.x, st.y, pinR, 0, Math.PI * 2);
            ctx.fillStyle = isActive ? pal.pinActiveFill : pal.pinFill;
            ctx.fill();
            ctx.lineWidth = 1.25;
            ctx.strokeStyle = isActive ? pal.pinActiveStroke : pal.pinStroke;
            ctx.stroke();

            // Number inside active pin, quiet dot inside inactive pins
            if (isActive) {
                ctx.fillStyle = pal.pinText;
                ctx.font = '600 8.5px "EB Garamond", Georgia, serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(String(s + 1), st.x, st.y + 0.5);
            } else {
                ctx.beginPath();
                ctx.arc(st.x, st.y, 1.5, 0, Math.PI * 2);
                ctx.fillStyle = pal.pinStroke;
                ctx.fill();
            }

            // City label placed left or right to prevent any overlap
            var dir = st.labelPos === 'left' ? -1 : 1;
            var lx = st.x + dir * (isActive ? 15 : 10);
            var ly = st.y + (st.city === 'Padmanabhapuram' ? 4 : (st.city === 'Thiruvananthapuram' ? -3 : (st.city === 'Jaipur' ? 8 : 1)));
            ctx.font = (isActive ? '600 ' : '') + '10.5px "EB Garamond", Georgia, serif';
            ctx.textAlign = dir < 0 ? 'right' : 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isActive ? pal.labelActive : pal.label;
            ctx.fillText(st.city, lx, ly);

            ctx.restore();
        }

        // Minimal scale + north mark + heatmap key (bottom corners)
        ctx.save();
        ctx.fillStyle = pal.label;
        ctx.strokeStyle = pal.label;
        ctx.lineWidth = 0.85;
        ctx.font = 'italic 9.5px "EB Garamond", Georgia, serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('January 2025 · 2,126 geotagged frames · click any stop', 18, h - 18);

        // North mark (bottom right)
        var nx = w - 22;
        var ny = h - 20;
        ctx.beginPath();
        ctx.moveTo(nx, ny + 5);
        ctx.lineTo(nx, ny - 7);
        ctx.lineTo(nx - 2.5, ny - 3.5);
        ctx.moveTo(nx, ny - 7);
        ctx.lineTo(nx + 2.5, ny - 3.5);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = '9px "EB Garamond", Georgia, serif';
        ctx.fillText('N', nx, ny - 13);
        ctx.restore();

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

    function resolveImgUrl(src) {
        if (!src) return '';
        if (scriptEl && scriptEl.src) {
            return new URL('..' + src, scriptEl.src).toString();
        }
        return src;
    }

    function renderPlate() {
        if (!data || !plateEl) return;
        var st = data.stops[activeIdx];
        var ph = st.photos[activePhotoIdx] || st.photos[0];

        if (plateImg) {
            plateImg.src = resolveImgUrl(ph.src);
            plateImg.alt = ph.building + ', ' + st.city;
        }
        if (plateEyebrow) {
            plateEyebrow.textContent = 'Stop ' + st.num + ' · ' + st.dates + ' · ' +
                st.lat.toFixed(2) + '°N, ' + st.lon.toFixed(2) + '°E';
        }
        if (plateTitle) {
            plateTitle.textContent = ph.building + ', ' + st.city;
        }
        if (plateMeta) {
            plateMeta.textContent = ph.meta;
        }
        if (plateNote) {
            plateNote.textContent = ph.note;
        }
        if (plateCount) {
            plateCount.textContent = st.photoCount + ' frames recorded in ' + st.city;
        }

        // Multi-plate switcher when a city has 2 architectural frames (Chandigarh, Ahmedabad)
        if (plateCounter) {
            plateCounter.innerHTML = '';
            if (st.photos.length > 1) {
                plateCounter.hidden = false;
                for (var i = 0; i < st.photos.length; i++) {
                    (function (pIdx) {
                        var b = document.createElement('button');
                        b.type = 'button';
                        b.className = 'india-plate-subbtn' + (pIdx === activePhotoIdx ? ' is-active' : '');
                        b.textContent = 'Plate ' + (pIdx + 1) + ' — ' + st.photos[pIdx].building.split(',')[0];
                        b.setAttribute('aria-pressed', String(pIdx === activePhotoIdx));
                        b.addEventListener('click', function () {
                            activePhotoIdx = pIdx;
                            renderPlate();
                        });
                        plateCounter.appendChild(b);
                    })(i);
                }
            } else {
                plateCounter.hidden = true;
            }
        }

        // Sync stop index strip
        if (stripEl) {
            var btns = stripEl.querySelectorAll('.india-stop-btn');
            for (var j = 0; j < btns.length; j++) {
                var act = j === activeIdx;
                btns[j].classList.toggle('is-active', act);
                btns[j].setAttribute('aria-pressed', String(act));
            }
        }
    }

    function selectStop(idx) {
        if (!data) return;
        activeIdx = (idx + data.stops.length) % data.stops.length;
        activePhotoIdx = 0;
        renderPlate();
        drawFrame(performance.now());
    }

    function pickStop(clientX, clientY) {
        if (!data) return -1;
        var rect = canvas.getBoundingClientRect();
        var mx = ((clientX - rect.left) / rect.width) * data.w;
        var my = ((clientY - rect.top) / rect.height) * data.h;
        var best = -1;
        var bestD2 = 24 * 24;
        for (var i = 0; i < data.stops.length; i++) {
            var dx = mx - data.stops[i].x;
            var dy = my - data.stops[i].y;
            var d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
                bestD2 = d2;
                best = i;
            }
        }
        return best;
    }

    canvas.addEventListener('pointermove', function (e) {
        var idx = pickStop(e.clientX, e.clientY);
        canvas.style.cursor = idx >= 0 ? 'pointer' : 'default';
        if (idx !== hoverIdx) {
            hoverIdx = idx;
            if (animDone || reducedMotion) drawFrame(performance.now());
        }
    });

    canvas.addEventListener('pointerleave', function () {
        if (hoverIdx !== -1) {
            hoverIdx = -1;
            if (animDone || reducedMotion) drawFrame(performance.now());
        }
    });

    canvas.addEventListener('click', function (e) {
        var idx = pickStop(e.clientX, e.clientY);
        if (idx >= 0) selectStop(idx);
    });

    if (prevBtn) prevBtn.addEventListener('click', function () { selectStop(activeIdx - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { selectStop(activeIdx + 1); });

    if (replayBtn) {
        replayBtn.addEventListener('click', function () {
            if (rafId) cancelAnimationFrame(rafId);
            animDone = false;
            animStart = performance.now();
            rafId = requestAnimationFrame(drawFrame);
        });
    }

    window.addEventListener('resize', function () {
        if (!data) return;
        resizeCanvas();
        drawFrame(performance.now());
    });

    if (window.MutationObserver) {
        new MutationObserver(function () {
            if (data) drawFrame(performance.now());
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    function init(json) {
        data = json;
        legs = [];
        for (var i = 0; i < data.stops.length - 1; i++) {
            var bend = (i % 2 === 0) ? 0.09 : -0.07;
            legs.push(buildCurve(data.stops[i], data.stops[i + 1], bend));
        }

        // Populate accessible numbered stop strip beneath the map
        if (stripEl) {
            stripEl.innerHTML = '';
            for (var s = 0; s < data.stops.length; s++) {
                (function (idx) {
                    var st = data.stops[idx];
                    var b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'india-stop-btn' + (idx === 0 ? ' is-active' : '');
                    b.setAttribute('aria-pressed', String(idx === 0));
                    b.textContent = st.num + ' ' + st.city;
                    b.addEventListener('click', function () { selectStop(idx); });
                    stripEl.appendChild(b);
                })(s);
            }
        }

        resizeCanvas();
        renderPlate();
        if (reducedMotion) {
            animDone = true;
            drawFrame(performance.now());
        } else {
            animDone = false;
            animStart = performance.now();
            rafId = requestAnimationFrame(drawFrame);
        }
    }

    fetch(dataUrl)
        .then(function (r) { return r.json(); })
        .then(init)
        .catch(function () {});
})();
