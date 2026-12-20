# equanimitus

## Keyword definitions

Write a Pandoc bracketed span in any Markdown post:

```markdown
I built this with [Hakyll]{.glossary definition="A static site generator written in Haskell."}.
```

Hover to read, or tap/click to pin the pop-frame open. Pinned pop-frames stay
open while scrolling, can be dragged by their title bar, collapsed to a single
bar, or closed with `×` or `Escape`. Keyboard users can Tab to a term and press
Enter or Space to pin or toggle it.

Optional attributes add extra Gwern-style metadata and context:

```markdown
[Bridge of Incidents]{.glossary definition="A sequence of apparently unrelated events leading toward an assumed outcome." meta="Concept" source="Neville Goddard" extra="Used here as a reflective metaphor for an unfolding journey."}
```

Supported optional attributes: `title`, `meta`, `source`, `extra`, `link`, and
`link-label`.

Definitions are plain text, not HTML or Markdown. Use single quotes around
the attribute if the definition contains double quotes:

```markdown
A [term]{.glossary definition='An explanation with "quoted words".'}.
```

Existing `.hover-preview` spans with `data-preview` remain supported.
Without JavaScript, keywords remain ordinary readable text.
The existing Hakyll/Pandoc compiler handles the span syntax; no new dependency
is needed. Post dates and publication behaviour are unchanged.
