---
title: Colophon
---

How This Site Is Built
======================

This site is built as a quiet reading room and monograph — fast, durable, free of trackers, and entirely owned as plain files in a Git repository. Every typographic and technical decision serves longevity over novelty.

---

### Static engine & ownership

The site is compiled with **Hakyll**, a static site generator written in Haskell with Pandoc under the hood. Essays, portfolio projects, and core pages live as plain Markdown and HTML files under version control. On every publish, GitHub Actions rebuilds the site into static HTML, CSS, and assets served via GitHub Pages.

- **Zero runtime database** — nothing to patch, migrate, or break between visits.
- **Zero cookies, analytics scripts, or advertising** — pages load immediately and leave the reader alone.
- **Complete portability** — the entire archive remains readable as plain text decades from now.

---

### Typography, ornament & dark mode

Body prose is set in **EB Garamond** at a calm 600 px reading measure with justified alignment and hyphenation, paired with small-caps display headings and restrained `0.5 px` hairline rules.

- **Drop caps:** Opening paragraphs use **ElzevierCaps** woodcut initials sized consistently at `7.2 em` with `display: flow-root` containment so shorter openings never tangle the second paragraph.
- **Monogram:** A custom inline SVG cursive **DH** mark (`20 × 11 px`) introduces every page, essay, and project narrative; `scrollbar-gutter: stable` locks its horizontal centre across short and long pages alike.
- **Archival dark mode:** A minimal top-left moon/sun toggle switches between warm off-white (`whitesmoke`) and archival charcoal (`#141412` ground / `#e6e2d9` ink), stored locally and applied before first paint so pages never flash.

---

### Pop-frame annotations & image rules

Inline glossary terms open **Gwern-style pop-frame** cards rather than sending readers away to another tab. Frames support hover preview, pinning, dragging, collapsing, and keyboard dismissal, with titlebars set in **EB Garamond** (`line-height: 1.4`) to keep descenders unclipped.

Photographs inside essays and project narratives follow three strict editorial layouts across the 600 px column: a full-width **single plate**, a **two-across** pair, or a **three-across** strip, with uniform `6 px` gutters throughout.

---

### Equanimitus Studio (browser CMS)

To keep publishing effortless without paying for hosted CMS software, the site includes a private single-page browser editor (**Equanimitus Studio**, at `/admin/`) that speaks directly to the GitHub API using a scoped fine-grained personal access token kept solely in the browser.

From any screen, it handles Markdown essays, live split-screen preview, a visual **pop-frame glossary builder**, drag-and-drop image uploads with automatic A/B/C layout selection, portfolio reordering, core page editing, atomic multi-file commits, and a live deploy status indicator.

---

### Commissions

If you are a founder, architect, writer, or boutique studio looking for an editorial website built with the same restraint and full source ownership, see the [Work](/work.html) page.
