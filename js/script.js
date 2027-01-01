//hello
//this file needs to write.

document.addEventListener("DOMContentLoaded", function () {
    var posts = document.getElementsByClassName('post-content');
    for (var i = 0; i < posts.length; i++) {
        var paragraphs = posts[i].getElementsByTagName('p');
        for (var j = 0; j < paragraphs.length; j++) {
            var p = paragraphs[j];
            if (p.closest('.img-row')) continue;
            if ((p.textContent || '').trim().length > 0) {
                p.classList.add('drop-cap-jerusalem');
                break;
            }
        }
    }

    // Place the DH monogram immediately beneath an opening H1 subtitle when present
    var mark = document.querySelector('#content .dh-mark');
    var firstPost = document.querySelector('#content .post-content');
    if (mark && firstPost) {
        var leadingH1 = firstPost.querySelector(':scope > h1:first-child, :scope > .dh-mark + h1');
        if (leadingH1) {
            leadingH1.insertAdjacentElement('afterend', mark);
            leadingH1.classList.add('has-dh-mark');
        }
    }

    // Move trailing "— Author" attributions out of blockquotes into .quote-author beneath them,
    // matching the Home page quote presentation while keeping Markdown source plain.
    var quotes = document.querySelectorAll('.post-content blockquote, .project-body blockquote');
    for (var q = 0; q < quotes.length; q++) {
        var bq = quotes[q];
        if (bq.nextElementSibling && bq.nextElementSibling.classList.contains('quote-author')) continue;
        var lastP = bq.querySelector(':scope > p:last-child');
        if (!lastP) continue;
        var nodes = Array.from(lastP.childNodes);
        var splitIdx = -1;
        var splitOffset = -1;
        var markerLen = 0;
        for (var n = nodes.length - 1; n >= 0; n--) {
            if (nodes[n].nodeType !== 3) continue;
            var txt = nodes[n].nodeValue;
            // Match " — Author" or " – Author" appearing after a closing quote or line break
            var m = txt.match(/(?:[”"’']\s+|\r?\n\s*)([—–]\s+)/);
            if (m && txt.lastIndexOf(m[1]) >= 0) {
                var dashPos = txt.indexOf(m[1], m.index);
                splitIdx = n;
                splitOffset = dashPos;
                markerLen = m[1].length;
                break;
            }
            // Or a text node starting directly with "— " right after a <br> or line end
            var mStart = txt.match(/^([—–]\s+)/);
            if (mStart && n > 0 && nodes[n - 1].nodeName === 'BR') {
                splitIdx = n;
                splitOffset = 0;
                markerLen = mStart[1].length;
                break;
            }
        }
        if (splitIdx === -1) continue;

        var targetNode = nodes[splitIdx];
        var beforeText = targetNode.nodeValue.slice(0, splitOffset).replace(/\s+$/, '');
        var afterText = targetNode.nodeValue.slice(splitOffset + markerLen);
        var authorP = document.createElement('p');
        authorP.className = 'quote-author';
        if (afterText.length > 0) {
            authorP.appendChild(document.createTextNode(afterText));
        }
        for (var k = splitIdx + 1; k < nodes.length; k++) {
            authorP.appendChild(nodes[k]);
        }
        if (beforeText.length > 0) {
            targetNode.nodeValue = beforeText;
        } else {
            lastP.removeChild(targetNode);
            if (lastP.lastChild && lastP.lastChild.nodeName === 'BR') {
                lastP.removeChild(lastP.lastChild);
            }
        }
        // Only insert if non-empty attribution remains
        if ((authorP.textContent || '').trim().length > 0) {
            bq.insertAdjacentElement('afterend', authorP);
        }
    }
});


// Markdown: [Hakyll]{.glossary definition="A static site generator."}
// Optional attributes: title, meta, source, extra, link, link-label
document.addEventListener('DOMContentLoaded', function () {
    const terms = Array.from(document.querySelectorAll('.glossary, .hover-preview')).filter(function (term) {
        const def = term.dataset.definition || term.dataset.preview || term.getAttribute('definition');
        return Boolean(def && def.trim());
    });
    if (!terms.length) return;

    function getAttr(el, name) {
        return el.dataset[name] || el.getAttribute('data-' + name) || el.getAttribute(name) || '';
    }

    function formatTitle(term) {
        const custom = getAttr(term, 'title');
        if (custom) return custom.trim();
        const text = (term.textContent || '').trim();
        return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Note';
    }

    function getPageTitle() {
        const h = document.getElementById('heading');
        return h ? h.textContent.trim() : '';
    }

    const popup = document.createElement('div');
    popup.className = 'glossary-popup';
    popup.id = 'glossary-definition';
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-modal', 'false');
    popup.hidden = true;

    popup.innerHTML =
        '<div class="gwern-titlebar">' +
            '<div class="gwern-controls">' +
                '<button type="button" class="gwern-btn gwern-close" aria-label="Close popup" title="Close">' +
                    '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>' +
                '</button>' +
                '<button type="button" class="gwern-btn gwern-pin" aria-label="Pin popup" aria-pressed="false" title="Pin popup">' +
                    '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M4 2h4l-.4 3.2L9 6.8v.9H6.5V10.5L6 11l-.5-.5V7.7H3v-.9l1.4-1.6L4 2z"/></svg>' +
                '</button>' +
                '<button type="button" class="gwern-btn gwern-collapse" aria-label="Collapse popup" aria-pressed="false" title="Collapse">' +
                    '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2.5 6h7"/></svg>' +
                '</button>' +
            '</div>' +
            '<span class="gwern-title"></span>' +
            '<span class="gwern-status-spacer" aria-hidden="true"></span>' +
        '</div>' +
        '<div class="gwern-body">' +
            '<div class="gwern-heading"></div>' +
            '<div class="gwern-meta"></div>' +
            '<p class="gwern-definition"></p>' +
            '<p class="gwern-extra" hidden></p>' +
            '<a class="gwern-source-link" target="_blank" rel="noopener noreferrer" hidden></a>' +
        '</div>' +
        '<div class="gwern-drawer" hidden>' +
            '<button type="button" class="gwern-drawer-toggle" aria-expanded="false">' +
                '<span class="gwern-drawer-label"></span>' +
                '<span class="gwern-drawer-hint"><span class="gwern-drawer-hint-text">Click to expand</span> <span class="gwern-chevron">&lsaquo;</span></span>' +
            '</button>' +
            '<div class="gwern-drawer-panel" hidden>' +
                '<ul class="gwern-term-list"></ul>' +
            '</div>' +
        '</div>';

    document.body.appendChild(popup);

    const titlebar = popup.querySelector('.gwern-titlebar');
    const titleEl = popup.querySelector('.gwern-title');
    const headingEl = popup.querySelector('.gwern-heading');
    const metaEl = popup.querySelector('.gwern-meta');
    const defEl = popup.querySelector('.gwern-definition');
    const extraEl = popup.querySelector('.gwern-extra');
    const linkEl = popup.querySelector('.gwern-source-link');
    const closeBtn = popup.querySelector('.gwern-close');
    const pinBtn = popup.querySelector('.gwern-pin');
    const collapseBtn = popup.querySelector('.gwern-collapse');
    const drawerEl = popup.querySelector('.gwern-drawer');
    const drawerToggle = popup.querySelector('.gwern-drawer-toggle');
    const drawerLabel = popup.querySelector('.gwern-drawer-label');
    const drawerHintText = popup.querySelector('.gwern-drawer-hint-text');
    const drawerPanel = popup.querySelector('.gwern-drawer-panel');
    const termList = popup.querySelector('.gwern-term-list');

    let active = null;
    let pinned = false;
    let collapsed = false;
    let manuallyMoved = false;
    let openTimer;
    let closeTimer;

    function setPinned(next) {
        pinned = next;
        popup.classList.toggle('is-pinned', pinned);
        pinBtn.setAttribute('aria-pressed', String(pinned));
        pinBtn.setAttribute('aria-label', pinned ? 'Unpin popup' : 'Pin popup');
        pinBtn.title = pinned ? 'Unpin popup' : 'Pin popup';
    }

    function setCollapsed(next) {
        collapsed = next;
        popup.classList.toggle('is-collapsed', collapsed);
        collapseBtn.setAttribute('aria-pressed', String(collapsed));
        collapseBtn.setAttribute('aria-label', collapsed ? 'Expand popup' : 'Collapse popup');
        collapseBtn.title = collapsed ? 'Expand' : 'Collapse';
        if (!manuallyMoved && active) position();
    }

    function setDrawerOpen(next) {
        drawerToggle.setAttribute('aria-expanded', String(next));
        drawerPanel.hidden = !next;
        drawerHintText.textContent = next ? 'Click to collapse' : 'Click to expand';
        if (!manuallyMoved && active) position();
    }

    function close() {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        if (active) {
            active.setAttribute('aria-expanded', 'false');
            active.removeAttribute('aria-describedby');
        }
        active = null;
        manuallyMoved = false;
        setPinned(false);
        setCollapsed(false);
        setDrawerOpen(false);
        popup.hidden = true;
    }

    function clampToViewport(left, top) {
        const gap = 10;
        const maxLeft = Math.max(gap, innerWidth - popup.offsetWidth - gap);
        const maxTop = Math.max(gap, innerHeight - popup.offsetHeight - gap);
        return {
            left: Math.max(gap, Math.min(left, maxLeft)),
            top: Math.max(gap, Math.min(top, maxTop))
        };
    }

    function position() {
        if (!active) return;
        const rect = active.getBoundingClientRect();
        const gap = 10;
        const below = rect.bottom + gap;
        const above = rect.top - popup.offsetHeight - gap;
        const chosenTop = below + popup.offsetHeight <= innerHeight - gap || above < gap ? below : above;
        const clamped = clampToViewport(rect.left, chosenTop);
        popup.style.left = clamped.left + 'px';
        popup.style.top = clamped.top + 'px';
    }

    function populateDrawer(currentTerm) {
        const others = terms.filter(function (t) { return t !== currentTerm; });
        termList.innerHTML = '';
        if (!others.length) {
            drawerEl.hidden = true;
            return;
        }
        drawerEl.hidden = false;
        drawerLabel.textContent = 'In this post (' + others.length + '):';
        others.forEach(function (other) {
            const li = document.createElement('li');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gwern-term-jump';
            btn.textContent = formatTitle(other);
            btn.addEventListener('click', function () {
                const keepPinned = pinned;
                manuallyMoved = true;
                open(other, { keepPosition: true });
                setPinned(keepPinned || true);
            });
            li.appendChild(btn);
            termList.appendChild(li);
        });
    }

    function open(term, options) {
        options = options || {};
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        if (active && active !== term) {
            active.setAttribute('aria-expanded', 'false');
            active.removeAttribute('aria-describedby');
        }
        active = term;

        const heading = formatTitle(term);
        const def = (term.dataset.definition || term.dataset.preview || term.getAttribute('definition') || '').trim();
        const customMeta = getAttr(term, 'meta').trim();
        const customSource = getAttr(term, 'source').trim();
        const extra = getAttr(term, 'extra').trim();
        const href = getAttr(term, 'link').trim();
        const hrefLabel = getAttr(term, 'link-label').trim() || 'Read more \u2192';
        const pageTitle = getPageTitle();

        titleEl.textContent = heading;
        headingEl.textContent = heading;
        popup.setAttribute('aria-label', heading + ' definition');

        const metaParts = [];
        metaParts.push(customMeta || 'Glossary note');
        if (customSource) metaParts.push(customSource);
        else if (pageTitle) metaParts.push(pageTitle);
        metaEl.textContent = metaParts.join(' \u00b7 ');

        defEl.textContent = def;

        if (extra) {
            extraEl.textContent = extra;
            extraEl.hidden = false;
        } else {
            extraEl.textContent = '';
            extraEl.hidden = true;
        }

        if (href && /^(\/|https?:\/\/)/i.test(href)) {
            linkEl.href = href;
            linkEl.textContent = hrefLabel;
            linkEl.hidden = false;
        } else {
            linkEl.removeAttribute('href');
            linkEl.hidden = true;
        }

        setCollapsed(false);
        setDrawerOpen(false);
        populateDrawer(term);

        popup.hidden = false;
        term.setAttribute('aria-expanded', 'true');
        term.setAttribute('aria-describedby', popup.id);

        if (!options.keepPosition) {
            manuallyMoved = false;
            position();
        } else {
            const rect = popup.getBoundingClientRect();
            const clamped = clampToViewport(rect.left, rect.top);
            popup.style.left = clamped.left + 'px';
            popup.style.top = clamped.top + 'px';
        }
    }

    function scheduleClose() {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        closeTimer = setTimeout(function () {
            if (!pinned && !popup.matches(':hover') && (!active || active !== document.activeElement)) {
                close();
            }
        }, 180);
    }

    closeBtn.addEventListener('click', close);
    pinBtn.addEventListener('click', function () { setPinned(!pinned); });
    collapseBtn.addEventListener('click', function () { setCollapsed(!collapsed); });
    drawerToggle.addEventListener('click', function () {
        setDrawerOpen(drawerToggle.getAttribute('aria-expanded') !== 'true');
    });

    // Dragging the title bar pins the pop-frame so it can sit aside while reading.
    let dragOffset = null;
    titlebar.addEventListener('pointerdown', function (event) {
        if (event.target.closest('button')) return;
        const rect = popup.getBoundingClientRect();
        dragOffset = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        popup.classList.add('is-dragging');
        setPinned(true);
        manuallyMoved = true;
        titlebar.setPointerCapture(event.pointerId);
    });
    titlebar.addEventListener('pointermove', function (event) {
        if (!dragOffset) return;
        const clamped = clampToViewport(event.clientX - dragOffset.x, event.clientY - dragOffset.y);
        popup.style.left = clamped.left + 'px';
        popup.style.top = clamped.top + 'px';
    });
    function endDrag() {
        if (!dragOffset) return;
        dragOffset = null;
        popup.classList.remove('is-dragging');
    }
    titlebar.addEventListener('pointerup', endDrag);
    titlebar.addEventListener('pointercancel', endDrag);

    terms.forEach(function (term) {
        term.classList.add('glossary-trigger');
        term.tabIndex = 0;
        term.setAttribute('role', 'button');
        term.setAttribute('aria-expanded', 'false');
        term.setAttribute('aria-controls', popup.id);

        term.addEventListener('pointerenter', function (event) {
            if (event.pointerType !== 'mouse') return;
            if (pinned && active !== term) return;
            clearTimeout(closeTimer);
            clearTimeout(openTimer);
            openTimer = setTimeout(function () { open(term); }, active ? 40 : 90);
        });
        term.addEventListener('pointerleave', scheduleClose);
        term.addEventListener('focus', function () {
            if (pinned && active !== term) return;
            open(term);
        });
        term.addEventListener('blur', function () {
            if (active === term && !pinned) scheduleClose();
        });

        function toggle() {
            if (active === term && pinned) close();
            else {
                open(term);
                setPinned(true);
            }
        }
        term.addEventListener('click', toggle);
        term.addEventListener('keydown', function (event) {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggle();
            }
        });
    });

    popup.addEventListener('pointerenter', function () { clearTimeout(closeTimer); });
    popup.addEventListener('pointerleave', scheduleClose);
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
    document.addEventListener('pointerdown', function (event) {
        if (active && !pinned && !active.contains(event.target) && !popup.contains(event.target)) {
            close();
        }
    });
    window.addEventListener('resize', function () {
        if (!active) return;
        if (pinned && manuallyMoved) {
            const rect = popup.getBoundingClientRect();
            const clamped = clampToViewport(rect.left, rect.top);
            popup.style.left = clamped.left + 'px';
            popup.style.top = clamped.top + 'px';
        } else {
            position();
        }
    });
    window.addEventListener('scroll', function (event) {
        if (!active || pinned || popup.contains(event.target)) return;
        close();
    }, true);
});

// Subtle top-left moon/sun dark mode toggle
document.addEventListener('DOMContentLoaded', function () {
    const toggle = document.getElementById('theme-toggle');
    if (!toggle) return;

    function sync(isDark) {
        toggle.setAttribute('aria-pressed', String(isDark));
        toggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        toggle.title = isDark ? 'Light mode' : 'Dark mode';
    }

    sync(document.documentElement.getAttribute('data-theme') === 'dark');

    toggle.addEventListener('click', function () {
        const nextDark = document.documentElement.getAttribute('data-theme') !== 'dark';
        if (nextDark) {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        try {
            localStorage.setItem('equanimitus-theme', nextDark ? 'dark' : 'light');
        } catch (e) {}
        sync(nextDark);
    });
});

// Quiet monograph lightbox and gentle below-fold plate reveal
document.addEventListener('DOMContentLoaded', function () {
    const projectPage = document.querySelector('.project-page');
    if (!projectPage) return;

    const plateImgs = Array.from(
        projectPage.querySelectorAll('.project-hero.is-wide-plate .project-plate img, .monograph-sequence .plate-fig img')
    );
    if (!plateImgs.length) return;

    // Gentle reveal for plates below the initial fold
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion && 'IntersectionObserver' in window) {
        const figs = Array.from(projectPage.querySelectorAll('.monograph-sequence .plate-fig'));
        const observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-revealed');
                    observer.unobserve(entry.target);
                }
            });
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });

        figs.forEach(function (fig) {
            const rect = fig.getBoundingClientRect();
            if (rect.top > window.innerHeight * 0.92) {
                fig.classList.add('will-reveal');
                observer.observe(fig);
            }
        });
    }

    // Minimal paper-ground lightbox for inspecting plates full-bleed
    const lb = document.createElement('div');
    lb.className = 'plate-lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Photograph viewer');
    lb.hidden = true;
    lb.innerHTML =
        '<button type="button" class="plate-lightbox-btn plate-lightbox-close" aria-label="Close">&times;</button>' +
        '<div class="plate-lightbox-stage">' +
            '<img class="plate-lightbox-img" src="" alt="" />' +
            '<div class="plate-lightbox-bar">' +
                '<span class="plate-lightbox-caption"></span>' +
                '<span class="plate-lightbox-controls">' +
                    '<button type="button" class="plate-lightbox-btn plate-lightbox-prev" aria-label="Previous plate">&larr;</button>' +
                    '<span class="plate-lightbox-counter"></span>' +
                    '<button type="button" class="plate-lightbox-btn plate-lightbox-next" aria-label="Next plate">&rarr;</button>' +
                '</span>' +
            '</div>' +
        '</div>';
    document.body.appendChild(lb);

    const lbImg = lb.querySelector('.plate-lightbox-img');
    const lbCap = lb.querySelector('.plate-lightbox-caption');
    const lbCounter = lb.querySelector('.plate-lightbox-counter');
    const btnClose = lb.querySelector('.plate-lightbox-close');
    const btnPrev = lb.querySelector('.plate-lightbox-prev');
    const btnNext = lb.querySelector('.plate-lightbox-next');
    let current = 0;
    let lastFocus = null;

    function getCaption(img) {
        const fig = img.closest('figure');
        if (!fig) return img.alt || '';
        const cap = fig.querySelector('figcaption');
        if (!cap) return img.alt || '';
        const clone = cap.cloneNode(true);
        const num = clone.querySelector('.plate-num');
        if (num) num.remove();
        return clone.textContent.trim();
    }

    function pad2(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function show(idx) {
        current = (idx + plateImgs.length) % plateImgs.length;
        const img = plateImgs[current];
        lbImg.src = img.currentSrc || img.src;
        lbImg.alt = img.alt || '';
        lbCap.textContent = getCaption(img);
        lbCounter.textContent = pad2(current + 1) + ' / ' + pad2(plateImgs.length);
    }

    function open(idx) {
        lastFocus = document.activeElement;
        show(idx);
        lb.hidden = false;
        requestAnimationFrame(function () {
            lb.classList.add('is-open');
        });
        btnClose.focus();
    }

    function close() {
        lb.classList.remove('is-open');
        setTimeout(function () {
            if (!lb.classList.contains('is-open')) lb.hidden = true;
        }, 180);
        if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    }

    plateImgs.forEach(function (img, idx) {
        img.addEventListener('click', function () {
            open(idx);
        });
    });

    btnClose.addEventListener('click', close);
    btnPrev.addEventListener('click', function (e) { e.stopPropagation(); show(current - 1); });
    btnNext.addEventListener('click', function (e) { e.stopPropagation(); show(current + 1); });
    lb.addEventListener('click', function (e) {
        if (e.target === lb) close();
    });
    document.addEventListener('keydown', function (e) {
        if (lb.hidden) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowLeft') show(current - 1);
        else if (e.key === 'ArrowRight') show(current + 1);
    });
});
