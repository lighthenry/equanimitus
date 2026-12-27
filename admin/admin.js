/* Equanimitus Studio — zero-cost GitHub-backed browser CMS for Dan Holy */
(function () {
    'use strict';

    const STORAGE_KEY = 'equanimitus_studio_session_v1';
    const DRAFTS_PREFIX = 'equanimitus_studio_draft_v1:';
    const PREFS_KEY = 'equanimitus_studio_prefs_v1';

    const SITE_BASE = (() => {
        const p = window.location.pathname;
        const idx = p.indexOf('/admin');
        if (idx >= 0) return p.slice(0, idx) + '/';
        return '/';
    })();

    const state = {
        token: '',
        remember: true,
        repo: 'lighthenry/equanimitus',
        branch: 'master',
        user: null,
        repoInfo: null,
        prefs: { optimiseMedia: true },

        posts: [],      // { name, path, sha, size, meta, body, raw, loaded }
        projects: [],   // { name, path, sha, size, meta, body, raw, loaded }
        media: [],      // { name, path, sha, size, download_url, dataUrl? }
        pages: [
            { path: 'contact.markdown', label: 'Portfolio Intro', live: 'contact.html', desc: 'Introductory paragraph and heading above your selected works.' },
            { path: 'about.md', label: 'About', live: 'about.html', desc: 'Your biography, principles, and note on the Dan Holy pseudonym.' },
            { path: 'work.markdown', label: 'Work', live: 'work.html', desc: 'Web design, architectural commissions, and advisory scope.' },
            { path: 'colophon.markdown', label: 'Colophon', live: 'colophon.html', desc: 'Typography, Hakyll build, dark mode, and Equanimitus Studio notes.' },
            { path: 'index.html', label: 'Home', live: 'index.html', desc: 'Opening paragraph, quote, and intro above the newest posts list.' },
        ],

        activeTab: 'articles',
        editingArticle: null,   // { isNew, originalPath, sha, meta, body, dirty }
        editingProject: null,   // { isNew, originalPath, sha, meta, body, dirty, pendingImage }
        editingPage: null,      // { path, sha, meta, body, dirty, live, isHtml }
        pendingArticleImages: {}, // { '/images/foo.jpg': { repoPath, base64, dataUrl, mime } }
        pendingProjectBodyImages: {},
        pendingPageImages: {},

        activeToolbarTarget: 'article-body',
        imageModalCallback: null,
        imageModalMode: 'article',
        imageLayout: {
            active: false,
            targetId: 'article-body',
            mode: 'big', // 'big' | 'row-3' | 'row-2'
            items: [],   // [{ name, repoPath, sitePath, dataUrl, alt, payload? }]
        },
        deployTimer: null,
        autosaveTimer: null,
    };

    const $ = (id) => document.getElementById(id);

    /* =========================================================
       UTF-8 <-> Base64 helpers & safe formatting
       ========================================================= */
    function utf8ToBase64(str) {
        const bytes = new TextEncoder().encode(str);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    function base64ToUtf8(b64) {
        const clean = (b64 || '').replace(/\s+/g, '');
        const binary = atob(clean);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new TextDecoder('utf-8').decode(bytes);
    }

    function arrayBufferToBase64(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeAttr(s) {
        return String(s ?? '')
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\r?\n/g, ' ');
    }

    function sanitizeUrl(url) {
        const u = String(url ?? '').trim();
        if (!u) return '';
        if (/^(https?:\/\/|mailto:|\/|\.\/|\.\.\/|#|data:image\/)/i.test(u)) return u;
        return '';
    }

    function resolveSiteAsset(src) {
        const s = String(src ?? '').trim();
        if (!s) return '';
        if (state.pendingArticleImages[s]) return state.pendingArticleImages[s].dataUrl;
        if (state.pendingProjectBodyImages[s]) return state.pendingProjectBodyImages[s].dataUrl;
        if (state.pendingPageImages[s]) return state.pendingPageImages[s].dataUrl;
        if (state.editingProject && state.editingProject.pendingImage && state.editingProject.pendingImage.sitePath === s) {
            return state.editingProject.pendingImage.dataUrl;
        }
        const mediaItem = state.media.find((m) => '/' + m.path === s);
        if (mediaItem && mediaItem.dataUrl) return mediaItem.dataUrl;
        if (/^(https?:\/\/|data:)/i.test(s)) return s;
        if (s.startsWith('/')) return SITE_BASE + s.slice(1);
        return s;
    }

    function resolveLivePageUrl(relPath) {
        return SITE_BASE + String(relPath || '').replace(/^\/+/, '');
    }

    function encodeRepoPath(path) {
        return path.split('/').map(encodeURIComponent).join('/');
    }

    function slugify(text) {
        return String(text || '')
            .toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64) || 'untitled';
    }

    function todayISO() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function formatDisplayDate(iso) {
        if (!iso) return '';
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso).trim());
        if (!m) return String(iso);
        const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    }

    function formatBytes(n) {
        if (!Number.isFinite(n)) return '';
        if (n < 1024) return n + ' B';
        if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
        return (n / (1024 * 1024)).toFixed(2) + ' MB';
    }

    function inferDateFromFilename(name) {
        const m = /^(\d{4}-\d{2}-\d{2})/.exec(name);
        return m ? m[1] : '';
    }

    function markdownToHtmlPath(repoPath) {
        return repoPath.replace(/\.(markdown|md|mkd)$/i, '.html');
    }

    /* =========================================================
       YAML Frontmatter parser & serializer
       ========================================================= */
    function parseFrontmatter(raw) {
        const text = String(raw || '').replace(/\r\n/g, '\n');
        const m = /^---\n([\s\S]*?)\n---(?:\n+|$)([\s\S]*)$/.exec(text);
        if (!m) return { meta: {}, body: text };

        const meta = {};
        const lines = m[1].split('\n');
        for (const line of lines) {
            if (!line.trim() || line.trim().startsWith('#')) continue;
            const idx = line.indexOf(':');
            if (idx === -1) continue;
            const key = line.slice(0, idx).trim();
            let val = line.slice(idx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                const quote = val[0];
                val = val.slice(1, -1);
                if (quote === '"') {
                    val = val.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
                } else {
                    val = val.replace(/''/g, "'");
                }
            }
            meta[key] = val;
        }
        return { meta, body: m[2] };
    }

    function yamlValue(val, forceQuote) {
        const s = String(val ?? '').trim();
        if (forceQuote || /[:#\[\]{}&*!|>'"%@`]/.test(s) || /^\s|\s$/.test(s) || /^(true|false|null|yes|no|\d+(\.\d+)?)$/i.test(s)) {
            return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
        }
        return s;
    }

    function serializeFrontmatter(meta, body, orderedKeys, quoteKeys = []) {
        const keys = [];
        for (const k of orderedKeys) {
            if (meta[k] !== undefined && String(meta[k]).trim() !== '') keys.push(k);
        }
        for (const k of Object.keys(meta)) {
            if (!keys.includes(k) && meta[k] !== undefined && String(meta[k]).trim() !== '') keys.push(k);
        }
        const fmLines = keys.map((k) => `${k}: ${yamlValue(meta[k], quoteKeys.includes(k))}`);
        const cleanBody = String(body || '').replace(/\r\n/g, '\n').replace(/^\n+/, '').replace(/\s+$/, '');
        return `---\n${fmLines.join('\n')}\n---\n\n${cleanBody}\n`;
    }

    /* =========================================================
       Toast notifications
       ========================================================= */
    function toast(message, opts = {}) {
        const el = document.createElement('div');
        el.className = 'toast' + (opts.type === 'error' ? ' is-error' : opts.type === 'ok' ? ' is-ok' : '');
        const text = document.createElement('div');
        text.textContent = message;
        el.appendChild(text);
        if (opts.linkUrl) {
            const a = document.createElement('a');
            a.href = opts.linkUrl;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = opts.linkLabel || 'View on GitHub →';
            el.appendChild(a);
        }
        $('toast-container').appendChild(el);
        const ms = opts.duration || (opts.type === 'error' ? 7000 : 4800);
        setTimeout(() => { el.remove(); }, ms);
    }

    /* =========================================================
       GitHub REST API & Atomic Multi-file Commits
       ========================================================= */
    async function ghFetch(endpoint, options = {}) {
        const url = endpoint.startsWith('http') ? endpoint : `https://api.github.com${endpoint}`;
        const headers = Object.assign({
            'Authorization': `Bearer ${state.token}`,
            'Accept': 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
        }, options.headers || {});
        if (options.body && typeof options.body === 'object' && !(options.body instanceof ArrayBuffer)) {
            headers['Content-Type'] = 'application/json';
            options = Object.assign({}, options, { body: JSON.stringify(options.body) });
        }
        const res = await fetch(url, Object.assign({}, options, { headers }));
        if (res.status === 204) return null;
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data.message || `GitHub API error (${res.status})`);
            err.status = res.status;
            err.data = data;
            throw err;
        }
        return data;
    }

    async function ghGetContents(repoPath) {
        return ghFetch(`/repos/${state.repo}/contents/${encodeRepoPath(repoPath)}?ref=${encodeURIComponent(state.branch)}`);
    }

    async function ghPutFile(repoPath, base64Content, message, sha) {
        const body = { message, content: base64Content, branch: state.branch };
        if (sha) body.sha = sha;
        return ghFetch(`/repos/${state.repo}/contents/${encodeRepoPath(repoPath)}`, {
            method: 'PUT',
            body,
        });
    }

    async function ghDeleteFile(repoPath, message, sha) {
        return ghFetch(`/repos/${state.repo}/contents/${encodeRepoPath(repoPath)}`, {
            method: 'DELETE',
            body: { message, sha, branch: state.branch },
        });
    }

    /**
     * Commit multiple creates/updates/deletes atomically in one Git commit
     * so GitHub Actions only rebuilds Pages once.
     * changes: [{ path, content?, base64?, delete?: boolean }]
     */
    async function ghAtomicCommit(message, changes) {
        const ref = await ghFetch(`/repos/${state.repo}/git/ref/heads/${encodeURIComponent(state.branch)}`);
        const parentCommitSha = ref.object.sha;
        const parentCommit = await ghFetch(`/repos/${state.repo}/git/commits/${parentCommitSha}`);
        const baseTreeSha = parentCommit.tree.sha;

        const tree = [];
        for (const ch of changes) {
            if (ch.delete) {
                tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: null });
            } else {
                const blob = await ghFetch(`/repos/${state.repo}/git/blobs`, {
                    method: 'POST',
                    body: {
                        content: ch.base64 !== undefined ? ch.base64 : ch.content,
                        encoding: ch.base64 !== undefined ? 'base64' : 'utf-8',
                    },
                });
                tree.push({ path: ch.path, mode: '100644', type: 'blob', sha: blob.sha });
            }
        }

        const newTree = await ghFetch(`/repos/${state.repo}/git/trees`, {
            method: 'POST',
            body: { base_tree: baseTreeSha, tree },
        });

        const newCommit = await ghFetch(`/repos/${state.repo}/git/commits`, {
            method: 'POST',
            body: { message, tree: newTree.sha, parents: [parentCommitSha] },
        });

        await ghFetch(`/repos/${state.repo}/git/refs/heads/${encodeURIComponent(state.branch)}`, {
            method: 'PATCH',
            body: { sha: newCommit.sha },
        });

        return newCommit;
    }

    /* =========================================================
       Session & Preferences
       ========================================================= */
    function loadPrefs() {
        try {
            const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
            state.prefs = Object.assign({ optimiseMedia: true }, p);
        } catch {
            state.prefs = { optimiseMedia: true };
        }
    }

    function savePrefs() {
        try { localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs)); } catch {}
    }

    function saveSession() {
        const payload = JSON.stringify({
            token: state.token,
            repo: state.repo,
            branch: state.branch,
        });
        try {
            localStorage.removeItem(STORAGE_KEY);
            sessionStorage.removeItem(STORAGE_KEY);
            (state.remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, payload);
        } catch {}
    }

    function loadSession() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed.token) return null;
            parsed.remember = Boolean(localStorage.getItem(STORAGE_KEY));
            return parsed;
        } catch {
            return null;
        }
    }

    function clearSession() {
        try {
            localStorage.removeItem(STORAGE_KEY);
            sessionStorage.removeItem(STORAGE_KEY);
        } catch {}
    }

    /* =========================================================
       Markdown + Pandoc .glossary renderer (zero dependencies)
       ========================================================= */
    function parsePandocAttrs(attrStr) {
        const attrs = {};
        const re = /([a-zA-Z0-9_-]+)\s*=\s*"((?:\\.|[^"\\])*)"/g;
        let m;
        while ((m = re.exec(attrStr)) !== null) {
            attrs[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        }
        return attrs;
    }

    function renderInline(rawText) {
        // Protect inline code & glossary spans with tokens before escaping/formatting
        const tokens = [];
        const stash = (html) => {
            const id = `\u0000T${tokens.length}\u0000`;
            tokens.push(html);
            return id;
        };

        let s = String(rawText ?? '');

        // Inline code
        s = s.replace(/`([^`]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

        // Pandoc glossary spans: [term]{.glossary definition="..." ...}
        s = s.replace(/\[([^\]]+)\]\{\s*\.glossary([^}]*)\}/g, (_, term, attrStr) => {
            const attrs = parsePandocAttrs(attrStr);
            const dataAttrs = [];
            for (const key of ['definition', 'title', 'meta', 'source', 'extra', 'link', 'link-label']) {
                if (attrs[key]) {
                    dataAttrs.push(`data-${key}="${escapeHtml(attrs[key])}"`);
                }
            }
            return stash(`<span class="glossary glossary-trigger" tabindex="0" ${dataAttrs.join(' ')}>${escapeHtml(term)}</span>`);
        });

        // Images ![alt](url)
        s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
            const safe = sanitizeUrl(resolveSiteAsset(url));
            if (!safe) return escapeHtml(alt);
            return stash(`<img src="${escapeHtml(safe)}" alt="${escapeHtml(alt)}" loading="lazy" />`);
        });

        // Links [label](url)
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
            const safe = sanitizeUrl(url);
            if (!safe) return escapeHtml(label);
            const href = safe.startsWith('/') ? resolveLivePageUrl(safe) : safe;
            const ext = /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
            return stash(`<a href="${escapeHtml(href)}"${ext}>${escapeHtml(label)}</a>`);
        });

        // Escape remaining HTML text
        s = escapeHtml(s);

        // Bold + italic
        s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
        s = s.replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1<em>$2</em>');
        s = s.replace(/(^|[^_\w])_([^_\n]+)_/g, '$1<em>$2</em>');

        // Restore stashed HTML tokens
        s = s.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
        return s;
    }

    function renderMarkdown(md) {
        const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
        const out = [];
        let i = 0;

        while (i < lines.length) {
            const line = lines[i];
            if (!line.trim()) { i++; continue; }

            // Fenced code block
            if (/^```/.test(line.trim())) {
                const codeLines = [];
                i++;
                while (i < lines.length && !/^```/.test(lines[i].trim())) {
                    codeLines.push(lines[i]);
                    i++;
                }
                i++;
                out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
                continue;
            }

            // Fenced div (e.g. ::: {.img-row .img-3} ... :::)
            const divOpen = /^:::\s*\{([^}]*)\}\s*$/.exec(line.trim());
            if (divOpen) {
                const classes = (divOpen[1].match(/\.[a-zA-Z0-9_-]+/g) || []).map((c) => c.slice(1));
                const innerLines = [];
                i++;
                while (i < lines.length && !/^:::\s*$/.test(lines[i].trim())) {
                    innerLines.push(lines[i]);
                    i++;
                }
                i++;
                const safeCls = classes.filter((c) => /^(img-row|img-2|img-3)$/.test(c)).join(' ');
                out.push(`<div class="${escapeHtml(safeCls)}">${renderMarkdown(innerLines.join('\n'))}</div>`);
                continue;
            }

            // Horizontal rule
            if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
                out.push('<hr />');
                i++;
                continue;
            }

            // Setext H1 / H2
            if (i + 1 < lines.length && /^=+\s*$/.test(lines[i + 1].trim()) && line.trim()) {
                out.push(`<h1>${renderInline(line.trim())}</h1>`);
                i += 2;
                continue;
            }
            if (i + 1 < lines.length && /^-+\s*$/.test(lines[i + 1].trim()) && line.trim() && !/^\s*[-*]/.test(line)) {
                out.push(`<h2>${renderInline(line.trim())}</h2>`);
                i += 2;
                continue;
            }

            // ATX heading
            const hm = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
            if (hm) {
                const lvl = hm[1].length;
                out.push(`<h${lvl}>${renderInline(hm[2])}</h${lvl}>`);
                i++;
                continue;
            }

            // Blockquote
            if (/^\s*>/.test(line)) {
                const qLines = [];
                while (i < lines.length && /^\s*>/.test(lines[i])) {
                    qLines.push(lines[i].replace(/^\s*>\s?/, ''));
                    i++;
                }
                out.push(`<blockquote>${renderMarkdown(qLines.join('\n'))}</blockquote>`);
                continue;
            }

            // Unordered list
            if (/^\s*[-*+]\s+/.test(line)) {
                const items = [];
                while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
                    items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*+]\s+/, ''))}</li>`);
                    i++;
                }
                out.push(`<ul>${items.join('')}</ul>`);
                continue;
            }

            // Ordered list
            if (/^\s*\d+\.\s+/.test(line)) {
                const items = [];
                while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
                    items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
                    i++;
                }
                out.push(`<ol>${items.join('')}</ol>`);
                continue;
            }

            // Paragraph
            const pLines = [];
            while (
                i < lines.length &&
                lines[i].trim() &&
                !/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(lines[i]) &&
                !/^(#{1,6})\s+/.test(lines[i]) &&
                !/^\s*>/.test(lines[i]) &&
                !/^\s*[-*+]\s+/.test(lines[i]) &&
                !/^\s*\d+\.\s+/.test(lines[i]) &&
                !/^```/.test(lines[i].trim()) &&
                !/^:::/.test(lines[i].trim())
            ) {
                if (pLines.length > 0 && i + 1 < lines.length && (/^=+\s*$/.test(lines[i + 1].trim()) || /^-+\s*$/.test(lines[i + 1].trim()))) {
                    break;
                }
                pLines.push(lines[i]);
                i++;
            }
            const figMatch = pLines.length === 1 && /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(pLines[0].trim());
            if (figMatch) {
                const safeSrc = sanitizeUrl(resolveSiteAsset(figMatch[2]));
                if (safeSrc) {
                    const cap = figMatch[1].trim();
                    out.push(`<figure><img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(cap)}" loading="lazy" />${cap ? `<figcaption>${escapeHtml(cap)}</figcaption>` : ''}</figure>`);
                    continue;
                }
            }
            const allImgs = pLines.length > 0 && pLines.every((pl) => /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.test(pl.trim()));
            out.push(`<p>${pLines.map(renderInline).join(allImgs ? '\n' : '<br />')}</p>`);
        }

        return out.join('\n');
    }

    function applyPreviewDropCapAndPopups(container) {
        const paragraphs = container.querySelectorAll('p');
        for (const p of paragraphs) {
            if (p.closest('.img-row')) continue;
            if ((p.textContent || '').trim().length > 0) {
                p.classList.add('drop-cap-jerusalem');
                break;
            }
        }
        container.querySelectorAll('.glossary-trigger').forEach((el) => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                openPreviewPopup(el);
            });
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openPreviewPopup(el);
                }
            });
        });
        container.querySelectorAll('blockquote').forEach((bq) => {
            if (bq.nextElementSibling && bq.nextElementSibling.classList.contains('quote-author')) return;
            const lastP = bq.querySelector(':scope > p:last-child');
            if (!lastP) return;
            const nodes = Array.from(lastP.childNodes);
            let splitIdx = -1;
            let splitOffset = -1;
            let markerLen = 0;
            for (let n = nodes.length - 1; n >= 0; n--) {
                if (nodes[n].nodeType !== 3) continue;
                const txt = nodes[n].nodeValue;
                const m = txt.match(/(?:[”"’']\s+|\r?\n\s*)([—–]\s+)/);
                if (m) {
                    splitIdx = n;
                    splitOffset = txt.indexOf(m[1], m.index);
                    markerLen = m[1].length;
                    break;
                }
                const mStart = txt.match(/^([—–]\s+)/);
                if (mStart && n > 0 && nodes[n - 1].nodeName === 'BR') {
                    splitIdx = n;
                    splitOffset = 0;
                    markerLen = mStart[1].length;
                    break;
                }
            }
            if (splitIdx === -1) return;
            const targetNode = nodes[splitIdx];
            const beforeText = targetNode.nodeValue.slice(0, splitOffset).replace(/\s+$/, '');
            const afterText = targetNode.nodeValue.slice(splitOffset + markerLen);
            const authorP = document.createElement('p');
            authorP.className = 'quote-author';
            if (afterText.length > 0) {
                authorP.appendChild(document.createTextNode(afterText));
            }
            for (let k = splitIdx + 1; k < nodes.length; k++) {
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
            if ((authorP.textContent || '').trim().length > 0) {
                bq.insertAdjacentElement('afterend', authorP);
            }
        });
    }

    function openPreviewPopup(el) {
        const popup = $('preview-popup');
        const heading = el.dataset.title || ((el.textContent || '').trim().replace(/^./, (c) => c.toUpperCase()) || 'Note');
        $('pp-title').textContent = heading;
        $('pp-heading').textContent = heading;
        const metaParts = [el.dataset.meta || 'Glossary note'];
        if (el.dataset.source) metaParts.push(el.dataset.source);
        $('pp-meta').textContent = metaParts.join(' · ');
        $('pp-def').textContent = el.dataset.definition || '';
        if (el.dataset.extra) {
            $('pp-extra').textContent = el.dataset.extra;
            $('pp-extra').hidden = false;
        } else {
            $('pp-extra').hidden = true;
        }
        const safeHref = sanitizeUrl(el.dataset.link || '');
        if (safeHref) {
            $('pp-link').href = safeHref;
            $('pp-link').textContent = el.dataset.linkLabel || 'Read more →';
            $('pp-link').hidden = false;
        } else {
            $('pp-link').hidden = true;
        }

        popup.hidden = false;
        const rect = el.getBoundingClientRect();
        const top = Math.min(window.innerHeight - popup.offsetHeight - 12, Math.max(12, rect.bottom + 8));
        const left = Math.min(window.innerWidth - popup.offsetWidth - 12, Math.max(12, rect.left));
        popup.style.top = top + 'px';
        popup.style.left = left + 'px';
    }

    /* =========================================================
       Image Reading & Optional Client-side Optimisation
       ========================================================= */
    function sanitizeImageFilename(name, forceJpg) {
        const parts = String(name || 'image').split('.');
        const ext = forceJpg ? 'jpg' : (parts.length > 1 ? parts.pop().toLowerCase().replace(/[^a-z0-9]/g, '') : 'jpg');
        const base = slugify(parts.join('.')) || 'image';
        return `${base}.${ext || 'jpg'}`;
    }

    function readFileAsImagePayload(file, shouldOptimise) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Could not read file'));
            reader.onload = () => {
                const rawDataUrl = reader.result;
                const isRasterOptimisable = shouldOptimise && /^image\/(jpeg|png|webp)$/i.test(file.type) && file.size > 180 * 1024;
                if (!isRasterOptimisable) {
                    const b64 = String(rawDataUrl).split(',')[1] || '';
                    resolve({
                        filename: sanitizeImageFilename(file.name, false),
                        base64: b64,
                        dataUrl: rawDataUrl,
                        size: file.size,
                        mime: file.type || 'image/jpeg',
                    });
                    return;
                }
                const img = new Image();
                img.onerror = () => {
                    const b64 = String(rawDataUrl).split(',')[1] || '';
                    resolve({ filename: sanitizeImageFilename(file.name, false), base64: b64, dataUrl: rawDataUrl, size: file.size, mime: file.type });
                };
                img.onload = () => {
                    const maxW = 1800;
                    const scale = img.width > maxW ? maxW / img.width : 1;
                    const w = Math.round(img.width * scale);
                    const h = Math.round(img.height * scale);
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    const outUrl = canvas.toDataURL('image/jpeg', 0.86);
                    const outB64 = outUrl.split(',')[1] || '';
                    const approxBytes = Math.round(outB64.length * 0.75);
                    if (approxBytes >= file.size * 0.95 && scale === 1) {
                        const origB64 = String(rawDataUrl).split(',')[1] || '';
                        resolve({ filename: sanitizeImageFilename(file.name, false), base64: origB64, dataUrl: rawDataUrl, size: file.size, mime: file.type });
                    } else {
                        resolve({ filename: sanitizeImageFilename(file.name, true), base64: outB64, dataUrl: outUrl, size: approxBytes, mime: 'image/jpeg' });
                    }
                };
                img.src = rawDataUrl;
            };
            reader.readAsDataURL(file);
        });
    }

    /* =========================================================
       Loading Repository Content
       ========================================================= */
    async function loadAllContent(showToast = false) {
        await Promise.all([loadPosts(), loadProjects(), loadMedia()]);
        renderArticlesList();
        renderPortfolioList();
        renderPagesList();
        renderMediaGrid();
        pollDeployStatus();
        if (showToast) toast('Refreshed from GitHub.', { type: 'ok' });
    }

    async function loadPosts() {
        const list = await ghGetContents('posts').catch((err) => {
            if (err.status === 404) return [];
            throw err;
        });
        const files = (Array.isArray(list) ? list : []).filter((f) => f.type === 'file' && /\.(markdown|md|mkd)$/i.test(f.name));
        const loaded = await Promise.all(files.map(async (f) => {
            const detail = await ghGetContents(f.path);
            const raw = base64ToUtf8(detail.content);
            const { meta, body } = parseFrontmatter(raw);
            return { name: f.name, path: f.path, sha: detail.sha, size: f.size, meta, body, raw };
        }));
        loaded.sort((a, b) => {
            const da = a.meta.date || inferDateFromFilename(a.name) || '';
            const db = b.meta.date || inferDateFromFilename(b.name) || '';
            return db.localeCompare(da) || b.name.localeCompare(a.name);
        });
        state.posts = loaded;
    }

    async function loadProjects() {
        const list = await ghGetContents('projects').catch((err) => {
            if (err.status === 404) return [];
            throw err;
        });
        const files = (Array.isArray(list) ? list : []).filter((f) => f.type === 'file' && /\.(markdown|md|mkd)$/i.test(f.name));
        const loaded = await Promise.all(files.map(async (f) => {
            const detail = await ghGetContents(f.path);
            const raw = base64ToUtf8(detail.content);
            const { meta, body } = parseFrontmatter(raw);
            return { name: f.name, path: f.path, sha: detail.sha, size: f.size, meta, body, raw };
        }));
        loaded.sort((a, b) => a.name.localeCompare(b.name));
        state.projects = loaded;
    }

    async function loadMedia() {
        const list = await ghGetContents('images').catch((err) => {
            if (err.status === 404) return [];
            throw err;
        });
        const files = (Array.isArray(list) ? list : []).filter((f) => f.type === 'file' && /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(f.name));
        state.media = files.map((f) => ({
            name: f.name,
            path: f.path,
            sha: f.sha,
            size: f.size,
            download_url: f.download_url,
            dataUrl: state.media.find((m) => m.sha === f.sha)?.dataUrl || '',
        })).sort((a, b) => a.name.localeCompare(b.name));
    }

    async function pollDeployStatus() {
        const pill = $('deploy-pill');
        const text = $('deploy-text');
        try {
            const res = await ghFetch(`/repos/${state.repo}/actions/runs?branch=${encodeURIComponent(state.branch)}&per_page=1`);
            const run = res?.workflow_runs?.[0];
            if (!run) { pill.hidden = true; return; }
            pill.hidden = false;
            pill.href = run.html_url;
            pill.classList.remove('is-live', 'is-building', 'is-failed');
            if (run.status === 'completed') {
                if (run.conclusion === 'success') {
                    pill.classList.add('is-live');
                    text.textContent = 'Live';
                } else {
                    pill.classList.add('is-failed');
                    text.textContent = run.conclusion || 'Failed';
                }
                clearTimeout(state.deployTimer);
            } else {
                pill.classList.add('is-building');
                text.textContent = run.status === 'queued' ? 'Queued' : 'Building…';
                clearTimeout(state.deployTimer);
                state.deployTimer = setTimeout(pollDeployStatus, 10000);
            }
        } catch {
            // Token may not have Actions read-only permission; hide silently.
            pill.hidden = true;
        }
    }

    function scheduleDeployCheck() {
        clearTimeout(state.deployTimer);
        state.deployTimer = setTimeout(pollDeployStatus, 3000);
    }

    /* =========================================================
       Navigation & Views
       ========================================================= */
    function switchView(viewId, tabName) {
        if (tabName) {
            state.activeTab = tabName;
            document.querySelectorAll('.nav-tab').forEach((btn) => {
                btn.classList.toggle('is-active', btn.dataset.tab === tabName);
            });
        }
        document.querySelectorAll('.studio-view').forEach((sec) => {
            sec.hidden = sec.id !== viewId;
        });
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function confirmDiscardIfDirty() {
        if (!$('view-article-editor').hidden && state.editingArticle?.dirty) {
            return window.confirm('You have unsaved changes in this article. Leave without publishing? (Your local draft is kept.)');
        }
        if (!$('view-project-editor').hidden && state.editingProject?.dirty) {
            return window.confirm('You have unsaved changes in this project. Leave without saving?');
        }
        if (!$('view-page-editor').hidden && state.editingPage?.dirty) {
            return window.confirm('You have unsaved changes in this page. Leave without publishing?');
        }
        return true;
    }

    /* =========================================================
       Articles List & Composer
       ========================================================= */
    function renderArticlesList() {
        const container = $('articles-list');
        const q = ($('articles-search').value || '').trim().toLowerCase();
        const items = state.posts.filter((p) => {
            if (!q) return true;
            return (p.meta.title || '').toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
        });

        if (!items.length) {
            container.innerHTML = `<div class="empty-state">${q ? 'No articles match that search.' : 'No articles yet. Click “+ New Article” to begin.'}</div>`;
            return;
        }

        container.innerHTML = '';
        for (const post of items) {
            const draftExists = Boolean(localStorage.getItem(DRAFTS_PREFIX + post.path));
            const row = document.createElement('div');
            row.className = 'article-row';

            const dateEl = document.createElement('div');
            dateEl.className = 'article-row-date';
            dateEl.textContent = post.meta.date || inferDateFromFilename(post.name) || '—';

            const main = document.createElement('div');
            main.className = 'article-row-main';
            const titleEl = document.createElement('div');
            titleEl.className = 'article-row-title';
            titleEl.textContent = post.meta.title || post.name;
            if (draftExists) {
                const badge = document.createElement('span');
                badge.className = 'badge';
                badge.textContent = 'Draft';
                titleEl.appendChild(badge);
            }
            const fileEl = document.createElement('div');
            fileEl.className = 'article-row-file';
            fileEl.textContent = post.path;
            main.appendChild(titleEl);
            main.appendChild(fileEl);
            main.addEventListener('click', () => openArticleEditor(post));

            const actions = document.createElement('div');
            actions.className = 'row-actions';
            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-quiet';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => openArticleEditor(post));
            const liveA = document.createElement('a');
            liveA.className = 'btn btn-quiet';
            liveA.href = resolveLivePageUrl(markdownToHtmlPath(post.path));
            liveA.target = '_blank';
            liveA.rel = 'noopener noreferrer';
            liveA.textContent = 'Live ↗';
            actions.appendChild(editBtn);
            actions.appendChild(liveA);

            row.appendChild(dateEl);
            row.appendChild(main);
            row.appendChild(actions);
            container.appendChild(row);
        }
    }

    function openArticleEditor(post = null) {
        const isNew = !post;
        const defaultDate = todayISO();
        state.pendingArticleImages = {};
        state.editingArticle = {
            isNew,
            originalPath: post ? post.path : null,
            sha: post ? post.sha : null,
            dirty: false,
            autoFilename: isNew,
        };

        const draftKey = DRAFTS_PREFIX + (isNew ? '__new_article__' : post.path);
        const savedDraftRaw = localStorage.getItem(draftKey);
        let title = post ? (post.meta.title || '') : '';
        let date = post ? (post.meta.date || inferDateFromFilename(post.name) || defaultDate) : defaultDate;
        let author = post ? (post.meta.author || '') : '';
        let filename = post ? post.name : `${defaultDate}-untitled.markdown`;
        let body = post ? post.body : '';

        $('article-draft-badge').hidden = true;
        $('article-discard-draft').hidden = true;

        if (savedDraftRaw) {
            try {
                const draft = JSON.parse(savedDraftRaw);
                if (draft && draft.body !== undefined) {
                    const useDraft = window.confirm('A local autosaved draft exists for this article. Restore it?');
                    if (useDraft) {
                        title = draft.title ?? title;
                        date = draft.date ?? date;
                        author = draft.author ?? author;
                        filename = draft.filename ?? filename;
                        body = draft.body ?? body;
                        state.editingArticle.dirty = true;
                        $('article-draft-badge').textContent = 'Restored local draft';
                        $('article-draft-badge').hidden = false;
                        $('article-discard-draft').hidden = false;
                    }
                }
            } catch {}
        }

        $('article-title').value = title;
        $('article-date').value = date;
        $('article-author').value = author;
        $('article-filename').value = filename;
        $('article-body').value = body;

        $('article-dirty-badge').hidden = !state.editingArticle.dirty;
        $('article-delete-btn').hidden = isNew;
        $('article-save-btn').textContent = isNew ? 'Publish' : 'Update Post';
        if (isNew) {
            $('article-live-link').hidden = true;
        } else {
            $('article-live-link').hidden = false;
            $('article-live-link').href = resolveLivePageUrl(markdownToHtmlPath(post.path));
        }

        updateArticlePreview();
        updateArticleStats();
        switchView('view-article-editor', 'articles');
    }

    function updateArticlePreview() {
        const title = $('article-title').value.trim() || 'Untitled';
        const date = $('article-date').value.trim();
        const author = $('article-author').value.trim();
        $('article-preview-heading').textContent = title;
        const infoParts = [];
        if (date) infoParts.push(formatDisplayDate(date));
        if (author) infoParts.push(`by ${author}`);
        $('article-preview-info').textContent = infoParts.join(' ');
        const content = $('article-preview-content');
        content.innerHTML = renderMarkdown($('article-body').value);
        applyPreviewDropCapAndPopups(content);
    }

    function updateArticleStats() {
        const text = $('article-body').value.trim();
        const words = text ? text.split(/\s+/).length : 0;
        const mins = Math.max(1, Math.round(words / 220));
        $('article-stats').textContent = words === 0 ? '0 words · 0 min read' : `${words.toLocaleString()} words · ${mins} min read`;
    }

    function markArticleDirty() {
        if (!state.editingArticle) return;
        state.editingArticle.dirty = true;
        $('article-dirty-badge').hidden = false;
        clearTimeout(state.autosaveTimer);
        state.autosaveTimer = setTimeout(() => {
            if (!state.editingArticle) return;
            const key = DRAFTS_PREFIX + (state.editingArticle.isNew ? '__new_article__' : state.editingArticle.originalPath);
            try {
                localStorage.setItem(key, JSON.stringify({
                    title: $('article-title').value,
                    date: $('article-date').value,
                    author: $('article-author').value,
                    filename: $('article-filename').value,
                    body: $('article-body').value,
                    savedAt: Date.now(),
                }));
                $('article-autosave-msg').textContent = 'Draft saved locally';
                $('article-discard-draft').hidden = false;
            } catch {}
        }, 700);
    }

    function syncArticleFilename() {
        if (!state.editingArticle || !state.editingArticle.autoFilename) return;
        const d = $('article-date').value.trim() || todayISO();
        const slug = slugify($('article-title').value);
        $('article-filename').value = `${d}-${slug}.markdown`;
    }

    async function saveArticle() {
        if (!state.editingArticle) return;
        const title = $('article-title').value.trim();
        const date = $('article-date').value.trim() || todayISO();
        const author = $('article-author').value.trim();
        let filename = $('article-filename').value.trim().replace(/^\/+/, '');
        if (!title) { toast('Please enter a title before publishing.', { type: 'error' }); $('article-title').focus(); return; }
        if (!filename) filename = `${date}-${slugify(title)}.markdown`;
        if (!/\.(markdown|md|mkd)$/i.test(filename)) filename += '.markdown';
        const targetPath = filename.startsWith('posts/') ? filename : `posts/${filename}`;

        const meta = { title, date };
        if (author) meta.author = author;
        const markdown = serializeFrontmatter(meta, $('article-body').value, ['title', 'date', 'author']);

        const btn = $('article-save-btn');
        btn.disabled = true;
        btn.textContent = 'Publishing…';

        try {
            const pendingImgs = Object.values(state.pendingArticleImages);
            const isRename = !state.editingArticle.isNew && state.editingArticle.originalPath !== targetPath;
            let commitUrl = '';

            if (pendingImgs.length > 0 || isRename) {
                const changes = pendingImgs.map((img) => ({ path: img.repoPath, base64: img.base64 }));
                changes.push({ path: targetPath, content: markdown });
                if (isRename) changes.push({ path: state.editingArticle.originalPath, delete: true });
                const commit = await ghAtomicCommit(
                    `${state.editingArticle.isNew ? 'Publish' : 'Update'} post: ${title}`,
                    changes
                );
                commitUrl = commit.html_url;
                state.pendingArticleImages = {};
            } else {
                const res = await ghPutFile(
                    targetPath,
                    utf8ToBase64(markdown),
                    `${state.editingArticle.isNew ? 'Publish' : 'Update'} post: ${title}`,
                    state.editingArticle.isNew ? undefined : state.editingArticle.sha
                );
                commitUrl = res?.commit?.html_url || '';
                state.editingArticle.sha = res?.content?.sha;
            }

            // Clear draft
            const oldKey = DRAFTS_PREFIX + (state.editingArticle.isNew ? '__new_article__' : state.editingArticle.originalPath);
            localStorage.removeItem(oldKey);
            localStorage.removeItem(DRAFTS_PREFIX + targetPath);

            state.editingArticle.isNew = false;
            state.editingArticle.originalPath = targetPath;
            state.editingArticle.autoFilename = false;
            state.editingArticle.dirty = false;
            $('article-dirty-badge').hidden = true;
            $('article-draft-badge').hidden = true;
            $('article-discard-draft').hidden = true;
            $('article-delete-btn').hidden = false;
            $('article-filename').value = targetPath.replace(/^posts\//, '');
            $('article-live-link').hidden = false;
            $('article-live-link').href = resolveLivePageUrl(markdownToHtmlPath(targetPath));
            $('article-autosave-msg').textContent = 'Published to GitHub';

            await loadAllContent();
            const refreshed = state.posts.find((p) => p.path === targetPath);
            if (refreshed) state.editingArticle.sha = refreshed.sha;

            scheduleDeployCheck();
            toast(`Published “${title}”. Your live site is rebuilding.`, { type: 'ok', linkUrl: commitUrl, linkLabel: 'View commit →' });
        } catch (err) {
            toast(`Publish failed: ${err.message}`, { type: 'error' });
        } finally {
            btn.disabled = false;
            btn.textContent = state.editingArticle?.isNew ? 'Publish' : 'Update Post';
        }
    }

    async function deleteArticle() {
        if (!state.editingArticle || state.editingArticle.isNew) return;
        const title = $('article-title').value || state.editingArticle.originalPath;
        if (!window.confirm(`Delete “${title}” permanently from GitHub?`)) return;
        try {
            await ghDeleteFile(state.editingArticle.originalPath, `Delete post: ${title}`, state.editingArticle.sha);
            localStorage.removeItem(DRAFTS_PREFIX + state.editingArticle.originalPath);
            state.editingArticle = null;
            await loadPosts();
            renderArticlesList();
            scheduleDeployCheck();
            switchView('view-articles', 'articles');
            toast(`Deleted “${title}”.`, { type: 'ok' });
        } catch (err) {
            toast(`Delete failed: ${err.message}`, { type: 'error' });
        }
    }

    /* =========================================================
       Portfolio List & Editor
       ========================================================= */
    function renderPortfolioList() {
        const container = $('portfolio-list');
        if (!state.projects.length) {
            container.innerHTML = '<div class="empty-state">No portfolio projects yet. Click “+ New Project” to add your first work.</div>';
            return;
        }
        container.innerHTML = '';
        state.projects.forEach((proj, idx) => {
            const card = document.createElement('div');
            card.className = 'proj-list-card';

            const thumb = document.createElement('div');
            const tone = proj.meta.tone || 'tone-stone';
            thumb.className = `proj-thumb ${tone}` + (proj.meta.image ? ' has-image' : '');
            if (proj.meta.image) {
                const img = document.createElement('img');
                img.src = resolveSiteAsset(proj.meta.image);
                img.alt = proj.meta.title || '';
                img.loading = 'lazy';
                thumb.appendChild(img);
            } else {
                const span = document.createElement('span');
                span.className = 'proj-thumb-num';
                span.textContent = `Plate ${proj.meta.number || String(idx + 1).padStart(2, '0')}`;
                thumb.appendChild(span);
            }

            const body = document.createElement('div');
            body.className = 'proj-list-body';
            const top = document.createElement('div');
            const title = document.createElement('h3');
            title.className = 'proj-list-title';
            title.textContent = `${proj.meta.number || String(idx + 1).padStart(2, '0')} · ${proj.meta.title || proj.name}`;
            const meta = document.createElement('div');
            meta.className = 'proj-list-meta';
            meta.textContent = [proj.meta.location, proj.meta.year, proj.meta.typology].filter(Boolean).join(' · ');
            top.appendChild(title);
            top.appendChild(meta);

            const actions = document.createElement('div');
            actions.className = 'proj-list-actions';
            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-primary';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => openProjectEditor(proj));

            const upBtn = document.createElement('button');
            upBtn.className = 'btn btn-quiet';
            upBtn.textContent = '↑';
            upBtn.title = 'Move earlier';
            upBtn.disabled = idx === 0;
            upBtn.addEventListener('click', () => swapProjects(idx, idx - 1));

            const downBtn = document.createElement('button');
            downBtn.className = 'btn btn-quiet';
            downBtn.textContent = '↓';
            downBtn.title = 'Move later';
            downBtn.disabled = idx === state.projects.length - 1;
            downBtn.addEventListener('click', () => swapProjects(idx, idx + 1));

            const liveA = document.createElement('a');
            liveA.className = 'btn btn-quiet';
            liveA.href = resolveLivePageUrl(markdownToHtmlPath(proj.path));
            liveA.target = '_blank';
            liveA.rel = 'noopener noreferrer';
            liveA.textContent = 'Live ↗';

            actions.appendChild(editBtn);
            actions.appendChild(upBtn);
            actions.appendChild(downBtn);
            actions.appendChild(liveA);

            body.appendChild(top);
            body.appendChild(actions);
            card.appendChild(thumb);
            card.appendChild(body);
            container.appendChild(card);
        });
    }

    async function swapProjects(i, j) {
        const a = state.projects[i];
        const b = state.projects[j];
        if (!a || !b) return;
        const suffixA = a.name.replace(/^\d+-/, '');
        const suffixB = b.name.replace(/^\d+-/, '');
        const numA = String(i + 1).padStart(2, '0');
        const numB = String(j + 1).padStart(2, '0');
        const newPathA = `projects/${numB}-${suffixA}`;
        const newPathB = `projects/${numA}-${suffixB}`;

        const order = state.projects.slice();
        order[i] = { ...b, newPath: newPathB, newNum: numA };
        order[j] = { ...a, newPath: newPathA, newNum: numB };

        try {
            toast('Reordering portfolio…');
            const changes = [];
            for (let k = 0; k < order.length; k++) {
                const p = order[k];
                const finalPath = p.newPath || p.path;
                const finalNum = p.newNum || p.meta.number || String(k + 1).padStart(2, '0');
                const prev = k > 0 ? '/' + markdownToHtmlPath(order[k - 1].newPath || order[k - 1].path) : '';
                const next = k < order.length - 1 ? '/' + markdownToHtmlPath(order[k + 1].newPath || order[k + 1].path) : '';
                const meta = { ...p.meta, number: finalNum };
                if (prev) meta.prevUrl = prev; else delete meta.prevUrl;
                if (next) meta.nextUrl = next; else delete meta.nextUrl;
                const content = serializeFrontmatter(meta, p.body, projectKeyOrder, ['number', 'year']);
                if (p.newPath && p.newPath !== p.path) changes.push({ path: p.path, delete: true });
                changes.push({ path: finalPath, content });
            }
            const commit = await ghAtomicCommit(`Reorder portfolio: ${a.meta.title} ↔ ${b.meta.title}`, changes);
            await loadProjects();
            renderPortfolioList();
            scheduleDeployCheck();
            toast('Portfolio reordered & links updated.', { type: 'ok', linkUrl: commit.html_url, linkLabel: 'View commit →' });
        } catch (err) {
            toast(`Reorder failed: ${err.message}`, { type: 'error' });
        }
    }

    async function autoLinkAllProjects() {
        if (!state.projects.length) return;
        try {
            const changes = state.projects.map((p, k) => {
                const prev = k > 0 ? '/' + markdownToHtmlPath(state.projects[k - 1].path) : '';
                const next = k < state.projects.length - 1 ? '/' + markdownToHtmlPath(state.projects[k + 1].path) : '';
                const meta = { ...p.meta, number: String(k + 1).padStart(2, '0') };
                if (prev) meta.prevUrl = prev; else delete meta.prevUrl;
                if (next) meta.nextUrl = next; else delete meta.nextUrl;
                return { path: p.path, content: serializeFrontmatter(meta, p.body, projectKeyOrder, ['number', 'year']) };
            });
            const commit = await ghAtomicCommit('Auto-link portfolio previous/next navigation', changes);
            await loadProjects();
            renderPortfolioList();
            scheduleDeployCheck();
            toast('All project numbers and prev/next links synced.', { type: 'ok', linkUrl: commit.html_url, linkLabel: 'View commit →' });
        } catch (err) {
            toast(`Sync failed: ${err.message}`, { type: 'error' });
        }
    }

    const projectKeyOrder = ['title', 'number', 'location', 'year', 'typology', 'layout', 'ratio', 'tone', 'image', 'heroCaption', 'prevUrl', 'nextUrl'];

    function populateProjectLinkSelects(currentPath, prevVal, nextVal) {
        const opts = [{ value: '', label: '— None —' }].concat(
            state.projects
                .filter((p) => p.path !== currentPath)
                .map((p) => ({ value: '/' + markdownToHtmlPath(p.path), label: `${p.meta.number || ''} ${p.meta.title || p.name}`.trim() }))
        );
        for (const [id, val] of [['proj-prev', prevVal], ['proj-next', nextVal]]) {
            const sel = $(id);
            sel.innerHTML = '';
            for (const o of opts) {
                const opt = document.createElement('option');
                opt.value = o.value;
                opt.textContent = o.label;
                if (o.value === (val || '')) opt.selected = true;
                sel.appendChild(opt);
            }
        }
    }

    function openProjectEditor(proj = null) {
        const isNew = !proj;
        const nextNum = String(state.projects.length + 1).padStart(2, '0');
        state.pendingProjectBodyImages = {};
        state.editingProject = {
            isNew,
            originalPath: proj ? proj.path : null,
            sha: proj ? proj.sha : null,
            dirty: false,
            autoFilename: isNew,
            pendingImage: null,
        };

        const m = proj ? proj.meta : {
            title: '',
            number: nextNum,
            location: '',
            year: String(new Date().getFullYear()),
            typology: '',
            layout: 'is-pair',
            ratio: 'ratio-4x3',
            tone: 'tone-stone',
            image: '',
            heroCaption: '',
            prevUrl: state.projects.length ? '/' + markdownToHtmlPath(state.projects[state.projects.length - 1].path) : '',
            nextUrl: '',
        };

        $('proj-title').value = m.title || '';
        $('proj-number').value = m.number || nextNum;
        $('proj-year').value = m.year || '';
        $('proj-location').value = m.location || '';
        $('proj-typology').value = m.typology || '';
        $('proj-caption').value = m.heroCaption || '';
        $('proj-filename').value = proj ? proj.name : `${nextNum}-new-project.markdown`;
        $('proj-image-path').value = m.image || '';
        $('proj-layout').value = m.layout || 'is-pair';
        $('proj-ratio').value = m.ratio || 'ratio-4x3';
        $('proj-body').value = proj ? proj.body : '';
        $('proj-optimise-img').checked = state.prefs.optimiseMedia;

        setSelectedTone(m.tone || 'tone-stone');
        populateProjectLinkSelects(proj ? proj.path : null, m.prevUrl, m.nextUrl);
        $('proj-clear-image-btn').hidden = !m.image;
        $('project-dirty-badge').hidden = true;
        $('project-delete-btn').hidden = isNew;
        $('project-save-btn').textContent = isNew ? 'Publish Project' : 'Save Project';
        if (isNew) {
            $('project-live-link').hidden = true;
        } else {
            $('project-live-link').hidden = false;
            $('project-live-link').href = resolveLivePageUrl(markdownToHtmlPath(proj.path));
        }

        updateProjectPreview();
        switchView('view-project-editor', 'portfolio');
    }

    function getSelectedTone() {
        return document.querySelector('#proj-tone-swatches .tone-swatch.is-active')?.dataset.tone || 'tone-stone';
    }

    function setSelectedTone(tone) {
        document.querySelectorAll('#proj-tone-swatches .tone-swatch').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.tone === tone);
        });
    }

    function markProjectDirty() {
        if (!state.editingProject) return;
        state.editingProject.dirty = true;
        $('project-dirty-badge').hidden = false;
    }

    function syncProjectFilename() {
        if (!state.editingProject || !state.editingProject.autoFilename) return;
        const num = String($('proj-number').value.trim() || '01').padStart(2, '0');
        $('proj-filename').value = `${num}-${slugify($('proj-title').value)}.markdown`;
    }

    function updateProjectPreview() {
        const title = $('proj-title').value.trim() || 'Untitled Project';
        const number = $('proj-number').value.trim() || '01';
        const location = $('proj-location').value.trim() || '—';
        const year = $('proj-year').value.trim() || '—';
        const typology = $('proj-typology').value.trim() || '—';
        const caption = $('proj-caption').value.trim();
        const ratio = $('proj-ratio').value || 'ratio-4x3';
        const tone = getSelectedTone();
        const imagePath = $('proj-image-path').value.trim();
        const imgSrc = imagePath ? resolveSiteAsset(imagePath) : '';

        $('proj-clear-image-btn').hidden = !imagePath;

        const plateHtml = imgSrc
            ? `<div class="project-plate has-image ${escapeHtml(ratio)} ${escapeHtml(tone)}"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" /></div>`
            : `<div class="project-plate ${escapeHtml(ratio)} ${escapeHtml(tone)}"><span class="plate-label">Plate ${escapeHtml(number)} — Primary View</span></div>`;

        const pageEl = $('proj-preview-page');
        pageEl.innerHTML = `
            <div class="site-heading" style="margin-top:0">Portfolio</div>
            <h1 style="font-size:1.85em;text-align:center;font-variant:small-caps;font-weight:600;margin:0 auto 20px;line-height:1.1">${escapeHtml(title)}</h1>
            <div class="project-meta-strip">
                <div class="project-meta-item"><span class="project-meta-label">Location</span><span class="project-meta-value">${escapeHtml(location)}</span></div>
                <div class="project-meta-item"><span class="project-meta-label">Year</span><span class="project-meta-value">${escapeHtml(year)}</span></div>
                <div class="project-meta-item"><span class="project-meta-label">Typology</span><span class="project-meta-value">${escapeHtml(typology)}</span></div>
            </div>
            <figure style="margin:0 0 22px">
                ${plateHtml}
                <figcaption class="project-figure-caption">${escapeHtml(caption)}</figcaption>
            </figure>
            <div class="site-post-content post-content">${renderMarkdown($('proj-body').value)}</div>
        `;
        applyPreviewDropCapAndPopups(pageEl.querySelector('.site-post-content'));

        const cardPlate = imgSrc
            ? `<div class="portfolio-plate has-image ${escapeHtml(ratio)} ${escapeHtml(tone)}"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" /></div>`
            : `<div class="portfolio-plate ${escapeHtml(ratio)} ${escapeHtml(tone)}"><span class="plate-label">Plate ${escapeHtml(number)}</span></div>`;

        $('proj-preview-card').innerHTML = `
            <div style="max-width:${$('proj-layout').value === 'is-wide' ? '100%' : '290px'};margin:0 auto">
                ${cardPlate}
                <div class="portfolio-caption">
                    <span class="portfolio-title">${escapeHtml(title)}</span>
                    <span class="portfolio-meta">${escapeHtml(location)} &middot; ${escapeHtml(year)}</span>
                </div>
            </div>
        `;
    }

    async function handleProjectImageFile(file) {
        if (!file || !file.type.startsWith('image/')) {
            toast('Please select an image file.', { type: 'error' });
            return;
        }
        try {
            const payload = await readFileAsImagePayload(file, $('proj-optimise-img').checked);
            const repoPath = `images/${payload.filename}`;
            const sitePath = `/${repoPath}`;
            state.editingProject.pendingImage = { ...payload, repoPath, sitePath };
            $('proj-image-path').value = sitePath;
            markProjectDirty();
            updateProjectPreview();
            toast(`Ready to upload ${payload.filename} (${formatBytes(payload.size)}) when you save.`, { type: 'ok' });
        } catch (err) {
            toast(`Could not process image: ${err.message}`, { type: 'error' });
        }
    }

    async function saveProject() {
        if (!state.editingProject) return;
        const title = $('proj-title').value.trim();
        if (!title) { toast('Please enter a project title.', { type: 'error' }); $('proj-title').focus(); return; }

        let filename = $('proj-filename').value.trim().replace(/^\/+/, '');
        if (!filename) filename = `${String($('proj-number').value.trim() || '01').padStart(2, '0')}-${slugify(title)}.markdown`;
        if (!/\.(markdown|md|mkd)$/i.test(filename)) filename += '.markdown';
        const targetPath = filename.startsWith('projects/') ? filename : `projects/${filename}`;

        const meta = {
            title,
            number: $('proj-number').value.trim() || '01',
            location: $('proj-location').value.trim(),
            year: $('proj-year').value.trim(),
            typology: $('proj-typology').value.trim(),
            layout: $('proj-layout').value,
            ratio: $('proj-ratio').value,
            tone: getSelectedTone(),
            image: $('proj-image-path').value.trim(),
            heroCaption: $('proj-caption').value.trim(),
            prevUrl: $('proj-prev').value,
            nextUrl: $('proj-next').value,
        };
        const content = serializeFrontmatter(meta, $('proj-body').value, projectKeyOrder, ['number', 'year']);

        const btn = $('project-save-btn');
        btn.disabled = true;
        btn.textContent = 'Saving…';

        try {
            const changes = [];
            const isRename = !state.editingProject.isNew && state.editingProject.originalPath !== targetPath;
            if (state.editingProject.pendingImage) {
                changes.push({ path: state.editingProject.pendingImage.repoPath, base64: state.editingProject.pendingImage.base64 });
            }
            const bodyImgs = Object.values(state.pendingProjectBodyImages);
            for (const bi of bodyImgs) {
                changes.push({ path: bi.repoPath, base64: bi.base64 });
            }
            if (isRename) changes.push({ path: state.editingProject.originalPath, delete: true });
            changes.push({ path: targetPath, content });

            let commitUrl = '';
            if (changes.length > 1) {
                const commit = await ghAtomicCommit(
                    `${state.editingProject.isNew ? 'Add' : 'Update'} portfolio project: ${title}`,
                    changes
                );
                commitUrl = commit.html_url;
            } else {
                const res = await ghPutFile(
                    targetPath,
                    utf8ToBase64(content),
                    `${state.editingProject.isNew ? 'Add' : 'Update'} portfolio project: ${title}`,
                    state.editingProject.isNew ? undefined : state.editingProject.sha
                );
                commitUrl = res?.commit?.html_url || '';
            }

            // Keep uploaded image previews visible immediately before Pages finishes rebuilding
            const cacheList = bodyImgs.slice();
            if (state.editingProject.pendingImage) cacheList.push(state.editingProject.pendingImage);
            for (const pi of cacheList) {
                const existing = state.media.find((m) => m.path === pi.repoPath);
                if (existing) existing.dataUrl = pi.dataUrl;
                else state.media.push({ name: pi.filename, path: pi.repoPath, sha: '', size: pi.size, dataUrl: pi.dataUrl });
            }
            state.pendingProjectBodyImages = {};
            state.editingProject.pendingImage = null;
            state.editingProject.isNew = false;
            state.editingProject.originalPath = targetPath;
            state.editingProject.autoFilename = false;
            state.editingProject.dirty = false;
            $('project-dirty-badge').hidden = true;
            $('project-delete-btn').hidden = false;
            $('project-filename').value = targetPath.replace(/^projects\//, '');
            $('project-live-link').hidden = false;
            $('project-live-link').href = resolveLivePageUrl(markdownToHtmlPath(targetPath));

            await loadAllContent();
            const refreshed = state.projects.find((p) => p.path === targetPath);
            if (refreshed) state.editingProject.sha = refreshed.sha;

            scheduleDeployCheck();
            toast(`Saved “${title}”. Your live site is rebuilding.`, { type: 'ok', linkUrl: commitUrl, linkLabel: 'View commit →' });
        } catch (err) {
            toast(`Save failed: ${err.message}`, { type: 'error' });
        } finally {
            btn.disabled = false;
            btn.textContent = state.editingProject?.isNew ? 'Publish Project' : 'Save Project';
        }
    }

    async function deleteProject() {
        if (!state.editingProject || state.editingProject.isNew) return;
        const title = $('proj-title').value || state.editingProject.originalPath;
        if (!window.confirm(`Delete project “${title}” from your Portfolio?`)) return;
        try {
            await ghDeleteFile(state.editingProject.originalPath, `Delete portfolio project: ${title}`, state.editingProject.sha);
            state.editingProject = null;
            await loadProjects();
            renderPortfolioList();
            scheduleDeployCheck();
            switchView('view-portfolio', 'portfolio');
            toast(`Deleted “${title}”.`, { type: 'ok' });
        } catch (err) {
            toast(`Delete failed: ${err.message}`, { type: 'error' });
        }
    }

    /* =========================================================
       Core Site Pages
       ========================================================= */
    function renderPagesList() {
        const grid = $('pages-list');
        grid.innerHTML = '';
        for (const p of state.pages) {
            const card = document.createElement('div');
            card.className = 'page-card';
            card.innerHTML = `
                <div class="field-label mono" style="margin:0">${escapeHtml(p.path)}</div>
                <h3>${escapeHtml(p.label)}</h3>
                <p>${escapeHtml(p.desc)}</p>
                <div class="row-actions"></div>
            `;
            const actions = card.querySelector('.row-actions');
            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-primary';
            editBtn.textContent = 'Edit Page';
            editBtn.addEventListener('click', () => openPageEditor(p));
            const liveA = document.createElement('a');
            liveA.className = 'btn btn-quiet';
            liveA.href = resolveLivePageUrl(p.live);
            liveA.target = '_blank';
            liveA.rel = 'noopener noreferrer';
            liveA.textContent = 'Live ↗';
            actions.appendChild(editBtn);
            actions.appendChild(liveA);
            grid.appendChild(card);
        }
    }

    async function openPageEditor(pageDef) {
        try {
            const detail = await ghGetContents(pageDef.path);
            const raw = base64ToUtf8(detail.content);
            const { meta, body } = parseFrontmatter(raw);
            const isHtml = pageDef.path.endsWith('.html');
            state.pendingPageImages = {};
            state.editingPage = { path: pageDef.path, sha: detail.sha, meta, body, dirty: false, live: pageDef.live, isHtml };
            $('page-path-label').textContent = pageDef.path;
            $('page-title').value = meta.title || pageDef.label;
            $('page-body').value = body;
            $('page-live-link').href = resolveLivePageUrl(pageDef.live);
            $('page-dirty-badge').hidden = true;
            updatePagePreview();
            switchView('view-page-editor', 'pages');
        } catch (err) {
            toast(`Could not load ${pageDef.path}: ${err.message}`, { type: 'error' });
        }
    }

    function updatePagePreview() {
        $('page-preview-heading').textContent = $('page-title').value.trim();
        const container = $('page-preview-content');
        if (state.editingPage?.isHtml) {
            container.innerHTML = $('page-body').value
                .replace(/\$partial\("templates\/dh-mark\.html"\)\$/g, '<div style="text-align:center;color:#aaa;font-size:0.75rem;margin:10px 0 20px;font-style:italic">[DH monogram]</div>')
                .replace(/\$partial\([^)]*\)\$/g, '<p style="color:#888;text-align:center;font-style:italic">[Recent posts list inserted automatically]</p>');
            container.querySelectorAll('.glossary').forEach((el) => {
                el.classList.add('glossary-trigger');
                el.setAttribute('tabindex', '0');
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openPreviewPopup(el);
                });
                el.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openPreviewPopup(el);
                    }
                });
            });
        } else {
            container.innerHTML = renderMarkdown($('page-body').value);
            applyPreviewDropCapAndPopups(container);
        }
    }

    async function savePage() {
        if (!state.editingPage) return;
        const meta = { ...state.editingPage.meta, title: $('page-title').value.trim() };
        const content = serializeFrontmatter(meta, $('page-body').value, ['title']);
        const btn = $('page-save-btn');
        btn.disabled = true;
        btn.textContent = 'Publishing…';
        try {
            const pageImgs = Object.values(state.pendingPageImages);
            let commitUrl = '';
            if (pageImgs.length > 0) {
                const changes = pageImgs.map((img) => ({ path: img.repoPath, base64: img.base64 }));
                changes.push({ path: state.editingPage.path, content });
                const commit = await ghAtomicCommit(`Update page: ${meta.title || state.editingPage.path}`, changes);
                commitUrl = commit.html_url;
                for (const pi of pageImgs) {
                    const existing = state.media.find((m) => m.path === pi.repoPath);
                    if (existing) existing.dataUrl = pi.dataUrl;
                    else state.media.push({ name: pi.filename, path: pi.repoPath, sha: '', size: pi.size, dataUrl: pi.dataUrl });
                }
                state.pendingPageImages = {};
                const refreshed = await ghGetContents(state.editingPage.path);
                state.editingPage.sha = refreshed.sha;
            } else {
                const res = await ghPutFile(
                    state.editingPage.path,
                    utf8ToBase64(content),
                    `Update page: ${meta.title || state.editingPage.path}`,
                    state.editingPage.sha
                );
                state.editingPage.sha = res?.content?.sha;
                commitUrl = res?.commit?.html_url || '';
            }
            state.editingPage.dirty = false;
            $('page-dirty-badge').hidden = true;
            await loadMedia();
            scheduleDeployCheck();
            toast(`Published ${state.editingPage.path}.`, { type: 'ok', linkUrl: commitUrl, linkLabel: 'View commit →' });
        } catch (err) {
            toast(`Save failed: ${err.message}`, { type: 'error' });
        } finally {
            btn.disabled = false;
            btn.textContent = 'Publish Page';
        }
    }

    /* =========================================================
       Media Library
       ========================================================= */
    function renderMediaGrid(targetId = 'media-grid', onPick = null) {
        const grid = $(targetId);
        if (!state.media.length) {
            grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1">No images in <code>images/</code> yet.</div>';
            return;
        }
        grid.innerHTML = '';
        for (const item of state.media) {
            const card = document.createElement('div');
            card.className = 'media-card';
            const src = item.dataUrl || resolveSiteAsset('/' + item.path);
            const thumb = document.createElement('div');
            thumb.className = 'media-thumb';
            const img = document.createElement('img');
            img.src = src;
            img.alt = item.name;
            img.loading = 'lazy';
            img.addEventListener('error', () => {
                if (item.download_url && img.src !== item.download_url) img.src = item.download_url;
            });
            thumb.appendChild(img);
            thumb.addEventListener('click', () => {
                if (onPick) onPick(item);
                else window.open(item.download_url || src, '_blank', 'noopener,noreferrer');
            });

            const info = document.createElement('div');
            info.className = 'media-info';
            const nameEl = document.createElement('div');
            nameEl.className = 'media-name';
            nameEl.textContent = item.name;
            nameEl.title = '/' + item.path;
            const sizeEl = document.createElement('div');
            sizeEl.className = 'media-size';
            sizeEl.textContent = formatBytes(item.size);
            info.appendChild(nameEl);
            info.appendChild(sizeEl);

            const actions = document.createElement('div');
            actions.className = 'media-actions';
            if (onPick) {
                const useBtn = document.createElement('button');
                useBtn.className = 'btn btn-primary';
                useBtn.style.width = '100%';
                useBtn.textContent = 'Use Image';
                useBtn.addEventListener('click', () => onPick(item));
                actions.appendChild(useBtn);
            } else {
                const copyBtn = document.createElement('button');
                copyBtn.className = 'btn btn-quiet';
                copyBtn.textContent = 'Copy path';
                copyBtn.addEventListener('click', () => {
                    navigator.clipboard?.writeText('/' + item.path);
                    toast(`Copied /${item.path}`, { type: 'ok' });
                });
                const delBtn = document.createElement('button');
                delBtn.className = 'btn btn-danger-ghost';
                delBtn.textContent = 'Delete';
                delBtn.addEventListener('click', async () => {
                    if (!window.confirm(`Delete ${item.path} from GitHub? Make sure no post or project still links to it.`)) return;
                    try {
                        await ghDeleteFile(item.path, `Delete image: ${item.path}`, item.sha);
                        await loadMedia();
                        renderMediaGrid();
                        scheduleDeployCheck();
                        toast(`Deleted ${item.name}.`, { type: 'ok' });
                    } catch (err) {
                        toast(`Delete failed: ${err.message}`, { type: 'error' });
                    }
                });
                actions.appendChild(copyBtn);
                actions.appendChild(delBtn);
            }
            info.appendChild(actions);
            card.appendChild(thumb);
            card.appendChild(info);
            grid.appendChild(card);
        }
    }

    async function uploadMediaFiles(files) {
        const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
        if (!list.length) return;
        try {
            const payloads = await Promise.all(list.map((f) => readFileAsImagePayload(f, state.prefs.optimiseMedia)));
            const changes = payloads.map((p) => ({ path: `images/${p.filename}`, base64: p.base64 }));
            toast(`Uploading ${payloads.length} image${payloads.length > 1 ? 's' : ''}…`);
            const commit = await ghAtomicCommit(
                `Upload image${payloads.length > 1 ? 's' : ''}: ${payloads.map((p) => p.filename).join(', ')}`,
                changes
            );
            for (const p of payloads) {
                const idx = state.media.findIndex((m) => m.name === p.filename);
                const rec = { name: p.filename, path: `images/${p.filename}`, sha: '', size: p.size, dataUrl: p.dataUrl };
                if (idx >= 0) state.media[idx] = rec; else state.media.push(rec);
            }
            await loadMedia();
            renderMediaGrid();
            scheduleDeployCheck();
            toast(`Uploaded ${payloads.length} image${payloads.length > 1 ? 's' : ''}.`, { type: 'ok', linkUrl: commit.html_url, linkLabel: 'View commit →' });
        } catch (err) {
            toast(`Upload failed: ${err.message}`, { type: 'error' });
        }
    }

    /* =========================================================
       Formatting Toolbar & Glossary Modal
       ========================================================= */
    function insertAroundSelection(textarea, before, after = '', placeholder = '') {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selected = textarea.value.slice(start, end) || placeholder;
        const replacement = before + selected + after;
        textarea.setRangeText(replacement, start, end, 'select');
        if (!textarea.value.slice(start, end) && placeholder) {
            textarea.selectionStart = start + before.length;
            textarea.selectionEnd = start + before.length + placeholder.length;
        }
        textarea.focus();
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function prefixSelectedLines(textarea, prefixFn) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        const lineStart = text.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = text.indexOf('\n', end);
        const sliceEnd = lineEnd === -1 ? text.length : lineEnd;
        const lines = text.slice(lineStart, sliceEnd).split('\n');
        const next = lines.map((l, i) => prefixFn(l, i)).join('\n');
        textarea.setRangeText(next, lineStart, sliceEnd, 'end');
        textarea.focus();
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function handleToolbarAction(targetId, action) {
        const ta = $(targetId);
        if (!ta) return;
        state.activeToolbarTarget = targetId;

        switch (action) {
            case 'bold': insertAroundSelection(ta, '**', '**', 'bold text'); break;
            case 'italic': insertAroundSelection(ta, '*', '*', 'italic text'); break;
            case 'h3': prefixSelectedLines(ta, (l) => (l.startsWith('### ') ? l : `### ${l || 'Section heading'}`)); break;
            case 'subtitle': {
                const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd).trim() || 'SECTION SUBTITLE';
                const eq = '='.repeat(Math.max(8, Math.min(28, sel.length)));
                insertAroundSelection(ta, '', `\n${eq}\n\n`, sel.toUpperCase());
                break;
            }
            case 'quote': prefixSelectedLines(ta, (l) => `> ${l}`); break;
            case 'ul': prefixSelectedLines(ta, (l) => `- ${l}`); break;
            case 'ol': prefixSelectedLines(ta, (l, i) => `${i + 1}. ${l}`); break;
            case 'hr': insertAroundSelection(ta, '\n---\n\n', '', ''); break;
            case 'link': {
                const url = window.prompt('Link URL (https:// or /posts/...):', 'https://');
                if (url) insertAroundSelection(ta, '[', `](${url.trim()})`, 'link text');
                break;
            }
            case 'image': {
                openImageLayoutModal(targetId, []);
                break;
            }
            case 'glossary': {
                const selected = ta.value.slice(ta.selectionStart, ta.selectionEnd).trim();
                $('gl-term').value = selected;
                $('gl-def').value = '';
                $('gl-meta').value = '';
                $('gl-source').value = '';
                $('gl-extra').value = '';
                $('gl-link').value = '';
                $('gl-link-label').value = '';
                updateGlossaryPreview();
                openModal('glossary-modal');
                (selected ? $('gl-def') : $('gl-term')).focus();
                break;
            }
        }
    }

    function isEditingHtmlPage(targetId) {
        return targetId === 'page-body' && Boolean(state.editingPage?.isHtml);
    }

    function buildGlossaryMarkdown() {
        const term = $('gl-term').value.trim() || 'term';
        const def = $('gl-def').value.trim();
        if (isEditingHtmlPage(state.activeToolbarTarget)) {
            const dataAttrs = [];
            if (def) dataAttrs.push(`data-definition="${escapeHtml(def)}"`);
            for (const [id, key] of [['gl-meta', 'meta'], ['gl-source', 'source'], ['gl-extra', 'extra'], ['gl-link', 'link'], ['gl-link-label', 'link-label']]) {
                const v = $(id).value.trim();
                if (v) dataAttrs.push(`data-${key}="${escapeHtml(v)}"`);
            }
            return `<span class="glossary" ${dataAttrs.join(' ')}>${escapeHtml(term)}</span>`;
        }
        const attrs = [];
        if (def) attrs.push(`definition="${escapeAttr(def)}"`);
        for (const [id, key] of [['gl-meta', 'meta'], ['gl-source', 'source'], ['gl-extra', 'extra'], ['gl-link', 'link'], ['gl-link-label', 'link-label']]) {
            const v = $(id).value.trim();
            if (v) attrs.push(`${key}="${escapeAttr(v)}"`);
        }
        return `[${term}]{.glossary ${attrs.join(' ')}}`;
    }

    function updateGlossaryPreview() {
        const term = $('gl-term').value.trim() || 'Term';
        const heading = term.charAt(0).toUpperCase() + term.slice(1);
        $('gl-prev-bar-title').textContent = heading;
        $('gl-prev-heading').textContent = heading;
        const metaParts = [$('gl-meta').value.trim() || 'Glossary note'];
        if ($('gl-source').value.trim()) metaParts.push($('gl-source').value.trim());
        $('gl-prev-meta').textContent = metaParts.join(' · ');
        $('gl-prev-def').textContent = $('gl-def').value.trim() || 'Your definition will appear here.';
        const extra = $('gl-extra').value.trim();
        if (extra) { $('gl-prev-extra').textContent = extra; $('gl-prev-extra').hidden = false; }
        else { $('gl-prev-extra').hidden = true; }
        const link = $('gl-link').value.trim();
        if (link) { $('gl-prev-link').textContent = $('gl-link-label').value.trim() || 'Read more →'; $('gl-prev-link').hidden = false; }
        else { $('gl-prev-link').hidden = true; }
        $('gl-prev-code').textContent = buildGlossaryMarkdown();
    }

    function stageBodyImage(targetId, item) {
        if (!item.payload) return;
        if (targetId === 'article-body') state.pendingArticleImages[item.sitePath] = item.payload;
        else if (targetId === 'proj-body') state.pendingProjectBodyImages[item.sitePath] = item.payload;
        else if (targetId === 'page-body') state.pendingPageImages[item.sitePath] = item.payload;
    }

    function buildImageLayoutMarkdown() {
        const { mode, items, targetId } = state.imageLayout;
        const valid = items.filter(Boolean);
        if (!valid.length) return '';
        if (isEditingHtmlPage(targetId)) {
            const fig = (it, showCap) => {
                const cap = String(it.alt || '').trim();
                return `<figure><img src="${escapeHtml(it.sitePath)}" alt="${escapeHtml(cap)}" />${showCap && cap ? `<figcaption>${escapeHtml(cap)}</figcaption>` : ''}</figure>`;
            };
            if (mode === 'row-3') {
                return `\n\n<div class="img-row img-3">\n${valid.slice(0, 3).map((it) => fig(it, false)).join('\n')}\n</div>\n\n`;
            }
            if (mode === 'row-2') {
                return `\n\n<div class="img-row img-2">\n${valid.slice(0, 2).map((it) => fig(it, true)).join('\n')}\n</div>\n\n`;
            }
            return `\n\n${valid.map((it) => fig(it, true)).join('\n\n')}\n\n`;
        }
        const imgLine = (it) => `![${String(it.alt || '').replace(/[\[\]]/g, '')}](${it.sitePath})`;
        if (mode === 'row-3') {
            return `\n\n::: {.img-row .img-3}\n${valid.slice(0, 3).map(imgLine).join('\n')}\n:::\n\n`;
        }
        if (mode === 'row-2') {
            return `\n\n::: {.img-row .img-2}\n${valid.slice(0, 2).map(imgLine).join('\n\n')}\n:::\n\n`;
        }
        return `\n\n${valid.map(imgLine).join('\n\n')}\n\n`;
    }

    function renderImageLayoutSlots() {
        const { mode, items } = state.imageLayout;
        document.querySelectorAll('.layout-opt').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.imgLayout === mode);
        });
        const slotsEl = $('selected-images-slots');
        slotsEl.className = `selected-slots layout-${mode}`;
        slotsEl.innerHTML = '';

        const targetCount = mode === 'row-3' ? 3 : mode === 'row-2' ? 2 : Math.max(1, items.length);
        const hintMap = {
            big: 'Full width across the text column.',
            'row-3': '3 images across the width with equal spacing.',
            'row-2': '2 images side by side across the width.',
        };
        $('selected-images-hint').textContent = hintMap[mode] || '';

        for (let idx = 0; idx < targetCount; idx++) {
            const item = items[idx];
            if (!item) {
                const empty = document.createElement('button');
                empty.type = 'button';
                empty.className = 'slot-empty';
                empty.innerHTML = `<span>+ Add image</span><small>Slot ${idx + 1}</small>`;
                empty.addEventListener('click', () => $('image-modal-file').click());
                slotsEl.appendChild(empty);
                continue;
            }
            const card = document.createElement('div');
            card.className = 'slot-card';
            const thumb = document.createElement('div');
            thumb.className = 'slot-thumb';
            const img = document.createElement('img');
            img.src = item.dataUrl || resolveSiteAsset(item.sitePath);
            img.alt = item.alt || item.name;
            thumb.appendChild(img);

            const ctrls = document.createElement('div');
            ctrls.className = 'slot-controls';
            const leftBtn = document.createElement('button');
            leftBtn.type = 'button';
            leftBtn.textContent = '←';
            leftBtn.title = 'Move left';
            leftBtn.disabled = idx === 0;
            leftBtn.addEventListener('click', () => {
                const tmp = items[idx - 1];
                items[idx - 1] = items[idx];
                items[idx] = tmp;
                renderImageLayoutSlots();
            });
            const rightBtn = document.createElement('button');
            rightBtn.type = 'button';
            rightBtn.textContent = '→';
            rightBtn.title = 'Move right';
            rightBtn.disabled = idx >= items.length - 1;
            rightBtn.addEventListener('click', () => {
                const tmp = items[idx + 1];
                items[idx + 1] = items[idx];
                items[idx] = tmp;
                renderImageLayoutSlots();
            });
            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.textContent = '×';
            rmBtn.title = 'Remove';
            rmBtn.addEventListener('click', () => {
                items.splice(idx, 1);
                renderImageLayoutSlots();
            });
            ctrls.appendChild(leftBtn);
            ctrls.appendChild(rightBtn);
            ctrls.appendChild(rmBtn);
            thumb.appendChild(ctrls);

            const cap = document.createElement('input');
            cap.type = 'text';
            cap.className = 'slot-caption-input';
            cap.placeholder = mode === 'row-3' ? 'Alt text (optional)' : 'Caption / alt text (optional)';
            cap.value = item.alt || '';
            cap.addEventListener('input', () => { item.alt = cap.value; });

            card.appendChild(thumb);
            card.appendChild(cap);
            slotsEl.appendChild(card);
        }

        const insertBtn = $('image-modal-insert-btn');
        insertBtn.disabled = items.length === 0;
        const labelCount = mode === 'row-3' ? Math.min(3, items.length) : mode === 'row-2' ? Math.min(2, items.length) : items.length;
        insertBtn.textContent = labelCount > 0 ? `Insert ${labelCount} Image${labelCount > 1 ? 's' : ''}` : 'Insert into Page';
    }

    async function openImageLayoutModal(targetId, initialFiles = []) {
        state.imageLayout.active = true;
        state.imageLayout.targetId = targetId;
        state.imageLayout.items = [];
        state.imageModalMode = targetId === 'article-body' ? 'article' : targetId === 'proj-body' ? 'project-body' : 'page';
        state.imageModalCallback = null;

        if (initialFiles.length) {
            for (const f of initialFiles) {
                try {
                    const payload = await readFileAsImagePayload(f, state.prefs.optimiseMedia);
                    const repoPath = `images/${payload.filename}`;
                    const sitePath = `/${repoPath}`;
                    state.imageLayout.items.push({
                        name: payload.filename,
                        repoPath,
                        sitePath,
                        dataUrl: payload.dataUrl,
                        alt: '',
                        payload: { ...payload, repoPath, sitePath },
                    });
                } catch (err) {
                    toast(`Could not read ${f.name}: ${err.message}`, { type: 'error' });
                }
            }
        }

        const count = state.imageLayout.items.length;
        state.imageLayout.mode = count >= 3 ? 'row-3' : count === 2 ? 'row-2' : 'big';

        $('image-modal-title').textContent = 'Insert Images';
        $('image-layout-section').hidden = false;
        $('image-modal-foot').hidden = false;
        renderImageLayoutSlots();
        renderMediaGrid('image-modal-grid', (item) => {
            const sitePath = item.sitePath || '/' + item.path;
            const max = state.imageLayout.mode === 'row-3' ? 3 : state.imageLayout.mode === 'row-2' ? 2 : 12;
            if (state.imageLayout.items.length >= max && (state.imageLayout.mode === 'row-2' || state.imageLayout.mode === 'row-3')) {
                toast(`This layout fits ${max} images. Remove one first or switch layout.`, { type: 'error' });
                return;
            }
            state.imageLayout.items.push({
                name: item.name,
                repoPath: item.path,
                sitePath,
                dataUrl: item.dataUrl || '',
                alt: '',
                payload: null,
            });
            renderImageLayoutSlots();
        });
        openModal('image-modal');
    }

    function openImageModal(onPick) {
        state.imageLayout.active = false;
        state.imageModalCallback = onPick;
        $('image-modal-title').textContent = 'Choose or Upload Image';
        $('image-layout-section').hidden = true;
        $('image-modal-foot').hidden = true;
        renderMediaGrid('image-modal-grid', (item) => {
            if (state.imageModalCallback) state.imageModalCallback(item);
        });
        openModal('image-modal');
    }

    function bindEditorDropZone(hostId, targetId) {
        const host = $(hostId);
        if (!host) return;
        const overlay = host.querySelector('.drop-overlay');
        let depth = 0;

        const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');

        host.addEventListener('dragenter', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth++;
            if (overlay) overlay.hidden = false;
        });
        host.addEventListener('dragover', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        });
        host.addEventListener('dragleave', (e) => {
            if (!hasFiles(e)) return;
            depth = Math.max(0, depth - 1);
            if (depth === 0 && overlay) overlay.hidden = true;
        });
        host.addEventListener('drop', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth = 0;
            if (overlay) overlay.hidden = true;
            const imgFiles = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
            if (!imgFiles.length) {
                toast('Please drop image files (JPEG, PNG, WebP, GIF, SVG).', { type: 'error' });
                return;
            }
            openImageLayoutModal(targetId, imgFiles);
        });
    }

    function openModal(id) {
        $(id).hidden = false;
    }

    function closeModal(id) {
        $(id).hidden = true;
    }

    /* =========================================================
       Sign-in & Sign-out
       ========================================================= */
    async function authenticateAndEnter(token, repoInput, branchInput, remember) {
        const cleanRepo = (repoInput || 'lighthenry/equanimitus').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
        if (!/^[^/\s]+\/[^/\s]+$/.test(cleanRepo)) {
            throw new Error('Repository must be in owner/repo format, e.g. lighthenry/equanimitus.');
        }

        state.token = token.trim();
        state.repo = cleanRepo;
        state.remember = Boolean(remember);

        const user = await ghFetch('/user');
        const repoInfo = await ghFetch(`/repos/${cleanRepo}`);
        if (repoInfo.permissions && !repoInfo.permissions.push) {
            throw new Error(`Signed in as @${user.login}, but this token does not have write access to ${cleanRepo}. Check Contents → Read and write.`);
        }

        state.user = user;
        state.repoInfo = repoInfo;
        state.branch = (branchInput || repoInfo.default_branch || 'master').trim();
        saveSession();

        $('login-view').hidden = true;
        $('app-view').hidden = false;
        $('view-site-link').href = resolveLivePageUrl('index.html');
        renderSettingsUserCard();
        await loadAllContent();
        switchView('view-articles', 'articles');
    }

    function renderSettingsUserCard() {
        const u = state.user;
        if (!u) return;
        $('settings-user-card').innerHTML = `
            <img src="${escapeHtml(u.avatar_url)}" alt="${escapeHtml(u.login)}" />
            <div>
                <div><strong>@${escapeHtml(u.login)}</strong> ${u.name ? `(${escapeHtml(u.name)})` : ''}</div>
                <div style="color:#777;font-size:11px">Connected to <code>${escapeHtml(state.repo)}</code> on <code>${escapeHtml(state.branch)}</code></div>
            </div>
        `;
        $('set-repo').value = state.repo;
        $('set-branch').value = state.branch;
        $('set-optimise-media').checked = state.prefs.optimiseMedia;
    }

    function signOut() {
        if (!confirmDiscardIfDirty()) return;
        clearSession();
        clearTimeout(state.deployTimer);
        state.token = '';
        state.user = null;
        state.posts = [];
        state.projects = [];
        state.media = [];
        state.editingArticle = null;
        state.editingProject = null;
        state.editingPage = null;
        $('token-input').value = '';
        $('app-view').hidden = true;
        $('login-view').hidden = false;
        toast('Signed out.');
    }

    /* =========================================================
       Event Wiring
       ========================================================= */
    function bindEvents() {
        // Login screen
        $('toggle-token-visibility').addEventListener('click', () => {
            const inp = $('token-input');
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            $('toggle-token-visibility').textContent = show ? 'Hide' : 'Show';
        });

        $('login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const errBox = $('login-error');
            const btn = $('login-submit');
            errBox.hidden = true;
            btn.disabled = true;
            btn.textContent = 'Verifying…';
            try {
                await authenticateAndEnter(
                    $('token-input').value,
                    $('repo-input').value,
                    $('branch-input').value,
                    $('remember-token').checked
                );
            } catch (err) {
                errBox.textContent = err.message || 'Sign-in failed.';
                errBox.hidden = false;
            } finally {
                btn.disabled = false;
                btn.textContent = 'Sign in to Studio';
            }
        });

        // Header nav
        document.querySelectorAll('.nav-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                if (!confirmDiscardIfDirty()) return;
                const map = { articles: 'view-articles', portfolio: 'view-portfolio', pages: 'view-pages', media: 'view-media' };
                switchView(map[tab.dataset.tab], tab.dataset.tab);
            });
        });
        $('brand-home').addEventListener('click', () => {
            if (!confirmDiscardIfDirty()) return;
            switchView('view-articles', 'articles');
        });
        $('sign-out-btn').addEventListener('click', signOut);
        $('open-settings').addEventListener('click', () => { renderSettingsUserCard(); openModal('settings-modal'); });

        // Articles
        $('articles-search').addEventListener('input', renderArticlesList);
        $('new-article-btn').addEventListener('click', () => openArticleEditor(null));
        $('article-back-btn').addEventListener('click', () => {
            if (!confirmDiscardIfDirty()) return;
            switchView('view-articles', 'articles');
        });
        $('article-title').addEventListener('input', () => { syncArticleFilename(); updateArticlePreview(); markArticleDirty(); });
        $('article-date').addEventListener('input', () => { syncArticleFilename(); updateArticlePreview(); markArticleDirty(); });
        $('article-author').addEventListener('input', () => { updateArticlePreview(); markArticleDirty(); });
        $('article-filename').addEventListener('input', () => { if (state.editingArticle) state.editingArticle.autoFilename = false; markArticleDirty(); });
        $('article-body').addEventListener('input', () => { updateArticlePreview(); updateArticleStats(); markArticleDirty(); });
        $('article-save-btn').addEventListener('click', saveArticle);
        $('article-delete-btn').addEventListener('click', deleteArticle);
        $('article-discard-draft').addEventListener('click', () => {
            if (!state.editingArticle) return;
            const key = DRAFTS_PREFIX + (state.editingArticle.isNew ? '__new_article__' : state.editingArticle.originalPath);
            localStorage.removeItem(key);
            if (!state.editingArticle.isNew) {
                const orig = state.posts.find((p) => p.path === state.editingArticle.originalPath);
                if (orig) openArticleEditor(orig);
            } else {
                openArticleEditor(null);
            }
            toast('Local draft discarded.');
        });

        // Editor view mode switcher
        document.querySelectorAll('[data-editor-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-editor-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
                $('article-workspace').className = `editor-workspace mode-${btn.dataset.editorMode}`;
            });
        });

        // Portfolio
        $('new-project-btn').addEventListener('click', () => openProjectEditor(null));
        $('autolink-projects-btn').addEventListener('click', autoLinkAllProjects);
        $('project-back-btn').addEventListener('click', () => {
            if (!confirmDiscardIfDirty()) return;
            switchView('view-portfolio', 'portfolio');
        });
        $('project-save-btn').addEventListener('click', saveProject);
        $('project-delete-btn').addEventListener('click', deleteProject);

        for (const id of ['proj-title', 'proj-number', 'proj-year', 'proj-location', 'proj-typology', 'proj-caption', 'proj-image-path', 'proj-layout', 'proj-ratio', 'proj-body', 'proj-prev', 'proj-next']) {
            $(id).addEventListener('input', () => {
                if (id === 'proj-title' || id === 'proj-number') syncProjectFilename();
                updateProjectPreview();
                markProjectDirty();
            });
        }
        $('proj-filename').addEventListener('input', () => { if (state.editingProject) state.editingProject.autoFilename = false; markProjectDirty(); });

        document.querySelectorAll('#proj-tone-swatches .tone-swatch').forEach((sw) => {
            sw.addEventListener('click', () => {
                setSelectedTone(sw.dataset.tone);
                updateProjectPreview();
                markProjectDirty();
            });
        });

        document.querySelectorAll('[data-proj-preview]').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-proj-preview]').forEach((b) => b.classList.toggle('is-active', b === btn));
                const showPage = btn.dataset.projPreview === 'page';
                $('proj-preview-page').hidden = !showPage;
                $('proj-preview-card').hidden = showPage;
            });
        });

        // Project image upload & drag-drop
        $('proj-upload-btn').addEventListener('click', () => $('proj-image-file').click());
        $('proj-image-file').addEventListener('change', (e) => {
            if (e.target.files?.[0]) handleProjectImageFile(e.target.files[0]);
            e.target.value = '';
        });
        $('proj-clear-image-btn').addEventListener('click', () => {
            $('proj-image-path').value = '';
            if (state.editingProject) state.editingProject.pendingImage = null;
            updateProjectPreview();
            markProjectDirty();
        });
        $('proj-pick-media-btn').addEventListener('click', () => {
            state.imageModalMode = 'project';
            openImageModal((item) => {
                $('proj-image-path').value = item.sitePath || '/' + item.path;
                if (state.editingProject && !item.isPending) state.editingProject.pendingImage = null;
                updateProjectPreview();
                markProjectDirty();
                closeModal('image-modal');
            });
        });
        const dropEl = $('proj-image-drop');
        dropEl.addEventListener('dragover', (e) => { e.preventDefault(); dropEl.classList.add('is-dragover'); });
        dropEl.addEventListener('dragleave', () => dropEl.classList.remove('is-dragover'));
        dropEl.addEventListener('drop', (e) => {
            e.preventDefault();
            dropEl.classList.remove('is-dragover');
            if (e.dataTransfer.files?.[0]) handleProjectImageFile(e.dataTransfer.files[0]);
        });

        // Pages
        $('page-back-btn').addEventListener('click', () => {
            if (!confirmDiscardIfDirty()) return;
            switchView('view-pages', 'pages');
        });
        $('page-title').addEventListener('input', () => {
            if (state.editingPage) state.editingPage.dirty = true;
            $('page-dirty-badge').hidden = false;
            updatePagePreview();
        });
        $('page-body').addEventListener('input', () => {
            if (state.editingPage) state.editingPage.dirty = true;
            $('page-dirty-badge').hidden = false;
            updatePagePreview();
        });
        $('page-save-btn').addEventListener('click', savePage);

        // Media library
        $('media-upload-btn').addEventListener('click', () => $('media-upload-input').click());
        $('media-upload-input').addEventListener('change', (e) => {
            uploadMediaFiles(e.target.files);
            e.target.value = '';
        });
        const mDrop = $('media-dropzone');
        mDrop.addEventListener('dragover', (e) => { e.preventDefault(); mDrop.classList.add('is-dragover'); });
        mDrop.addEventListener('dragleave', () => mDrop.classList.remove('is-dragover'));
        mDrop.addEventListener('drop', (e) => {
            e.preventDefault();
            mDrop.classList.remove('is-dragover');
            uploadMediaFiles(e.dataTransfer.files);
        });

        // Editor drag-and-drop image zones (articles, project narrative, core pages)
        bindEditorDropZone('article-workspace', 'article-body');
        bindEditorDropZone('proj-body-drop', 'proj-body');
        bindEditorDropZone('page-workspace', 'page-body');

        // Layout picker buttons (A: Big, B: 3 across, C: 2 across)
        document.querySelectorAll('.layout-opt').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.imageLayout.mode = btn.dataset.imgLayout;
                renderImageLayoutSlots();
            });
        });

        // Insert selected image layout into target editor
        $('image-modal-insert-btn').addEventListener('click', () => {
            const { targetId, items, mode } = state.imageLayout;
            const ta = $(targetId);
            if (!ta || !items.length) return;
            const used = mode === 'row-3' ? items.slice(0, 3) : mode === 'row-2' ? items.slice(0, 2) : items;
            for (const it of used) stageBodyImage(targetId, it);
            const snippet = buildImageLayoutMarkdown();
            insertAroundSelection(ta, snippet, '', '');
            closeModal('image-modal');
            toast(`Added ${used.length} image${used.length > 1 ? 's' : ''} (${mode === 'row-3' ? '3 across' : mode === 'row-2' ? '2 across' : 'Big'}). Publish to push live.`, { type: 'ok' });
        });

        // Image picker modal upload (supports multiple files)
        $('image-modal-upload-btn').addEventListener('click', () => $('image-modal-file').click());
        $('image-modal-file').addEventListener('change', async (e) => {
            const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
            e.target.value = '';
            if (!files.length) return;
            try {
                if (state.imageLayout.active) {
                    for (const file of files) {
                        const payload = await readFileAsImagePayload(file, state.prefs.optimiseMedia);
                        const repoPath = `images/${payload.filename}`;
                        const sitePath = `/${repoPath}`;
                        state.imageLayout.items.push({
                            name: payload.filename,
                            repoPath,
                            sitePath,
                            dataUrl: payload.dataUrl,
                            alt: '',
                            payload: { ...payload, repoPath, sitePath },
                        });
                    }
                    renderImageLayoutSlots();
                    return;
                }

                // Single-image cover picker mode (Portfolio project cover photo)
                const file = files[0];
                const payload = await readFileAsImagePayload(file, state.prefs.optimiseMedia);
                const repoPath = `images/${payload.filename}`;
                const sitePath = `/${repoPath}`;
                let isPending = false;
                if (state.imageModalMode === 'project' && state.editingProject) {
                    state.editingProject.pendingImage = { ...payload, repoPath, sitePath };
                    isPending = true;
                } else {
                    await uploadMediaFiles([file]);
                }
                if (state.imageModalCallback) {
                    state.imageModalCallback({ name: payload.filename, path: repoPath, sitePath, dataUrl: payload.dataUrl, isPending });
                }
            } catch (err) {
                toast(`Image error: ${err.message}`, { type: 'error' });
            }
        });

        // Toolbars
        document.querySelectorAll('.toolbar').forEach((tb) => {
            const targetId = tb.dataset.target;
            tb.querySelectorAll('.tb-btn[data-action]').forEach((btn) => {
                btn.addEventListener('click', () => handleToolbarAction(targetId, btn.dataset.action));
            });
        });

        // Glossary builder modal
        for (const id of ['gl-term', 'gl-def', 'gl-meta', 'gl-source', 'gl-extra', 'gl-link', 'gl-link-label']) {
            $(id).addEventListener('input', updateGlossaryPreview);
        }
        $('gl-insert-btn').addEventListener('click', () => {
            if (!$('gl-term').value.trim() || !$('gl-def').value.trim()) {
                toast('Enter both a highlighted term and a definition.', { type: 'error' });
                return;
            }
            const ta = $(state.activeToolbarTarget || 'article-body');
            const snippet = buildGlossaryMarkdown();
            ta.setRangeText(snippet, ta.selectionStart, ta.selectionEnd, 'end');
            ta.focus();
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            closeModal('glossary-modal');
        });

        // Settings modal
        $('refresh-all-btn').addEventListener('click', () => loadAllContent(true));
        $('clear-drafts-btn').addEventListener('click', () => {
            Object.keys(localStorage).filter((k) => k.startsWith(DRAFTS_PREFIX)).forEach((k) => localStorage.removeItem(k));
            renderArticlesList();
            toast('Cleared local autosaved drafts.', { type: 'ok' });
        });
        $('settings-save-btn').addEventListener('click', async () => {
            state.prefs.optimiseMedia = $('set-optimise-media').checked;
            savePrefs();
            const newRepo = $('set-repo').value.trim();
            const newBranch = $('set-branch').value.trim();
            if (newRepo !== state.repo || newBranch !== state.branch) {
                try {
                    await authenticateAndEnter(state.token, newRepo, newBranch, state.remember);
                    closeModal('settings-modal');
                    toast('Updated repository settings.', { type: 'ok' });
                } catch (err) {
                    toast(err.message, { type: 'error' });
                }
            } else {
                closeModal('settings-modal');
                toast('Settings saved.', { type: 'ok' });
            }
        });

        // Modal close buttons & backdrop clicks
        document.querySelectorAll('[data-close-modal]').forEach((btn) => {
            btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
        });
        document.querySelectorAll('.modal-backdrop').forEach((bd) => {
            bd.addEventListener('click', (e) => {
                if (e.target === bd) bd.hidden = true;
            });
        });

        // Preview popup close
        $('pp-close').addEventListener('click', () => { $('preview-popup').hidden = true; });
        document.addEventListener('click', (e) => {
            const pop = $('preview-popup');
            if (!pop.hidden && !pop.contains(e.target) && !e.target.classList.contains('glossary-trigger')) {
                pop.hidden = true;
            }
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-backdrop').forEach((bd) => { bd.hidden = true; });
                $('preview-popup').hidden = true;
                return;
            }
            const mod = e.metaKey || e.ctrlKey;
            if (!mod) return;
            if (e.key.toLowerCase() === 's') {
                if (!$('view-article-editor').hidden) { e.preventDefault(); saveArticle(); }
                else if (!$('view-project-editor').hidden) { e.preventDefault(); saveProject(); }
                else if (!$('view-page-editor').hidden) { e.preventDefault(); savePage(); }
            }
            const active = document.activeElement;
            if (active && (active.id === 'article-body' || active.id === 'proj-body' || active.id === 'page-body')) {
                if (e.key.toLowerCase() === 'b') { e.preventDefault(); handleToolbarAction(active.id, 'bold'); }
                else if (e.key.toLowerCase() === 'i') { e.preventDefault(); handleToolbarAction(active.id, 'italic'); }
                else if (e.key.toLowerCase() === 'k') { e.preventDefault(); handleToolbarAction(active.id, 'link'); }
            }
        });

        // Warn before closing tab with unsaved changes
        window.addEventListener('beforeunload', (e) => {
            const dirty =
                (!$('view-article-editor').hidden && state.editingArticle?.dirty) ||
                (!$('view-project-editor').hidden && state.editingProject?.dirty) ||
                (!$('view-page-editor').hidden && state.editingPage?.dirty);
            if (dirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        });
    }

    /* =========================================================
       Boot
       ========================================================= */
    async function init() {
        loadPrefs();
        bindEvents();
        $('login-back-link').href = resolveLivePageUrl('index.html');
        const saved = loadSession();
        if (saved && saved.token) {
            try {
                await authenticateAndEnter(saved.token, saved.repo, saved.branch, saved.remember);
            } catch (err) {
                $('login-error').textContent = `Could not restore previous session: ${err.message}`;
                $('login-error').hidden = false;
                $('repo-input').value = saved.repo || 'lighthenry/equanimitus';
                $('branch-input').value = saved.branch || '';
            }
        }
    }

    document.addEventListener('DOMContentLoaded', init);
})();
