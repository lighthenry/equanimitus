---
title: The Room as a Tool
date: 2026-12-22
---

People, Ideas, Machines
=======================

Most organisations in Britain — and most design practices — are running the stack backwards. When a project slips, a budget balloons, or a new wave of software arrives, they reach straight for the third layer. Buy the licences. Announce the transformation. Bolt an AI copilot onto a meeting room built for 1914. Then wonder why margins stay flat and good people leave.

Colonel John Boyd had the order right half a century ago: [People, Ideas, Machines]{.glossary definition="John Boyd's causal hierarchy of execution: select and trust capable people first, align them around clear testable ideas and feedback loops second, and only then apply machines to amplify their reach." meta="Doctrine" source="John Boyd; cited across Dominic Cummings' essays" extra="Reversing the stack — buying machines to compensate for weak teams or muddled objectives — accelerates noise rather than output."} — *in that exact order.* Reverse it and you do not get leverage. You get faster paperwork inside a broken room.

This essay is a short statement of what I build and why. Across a dry-stone arch in Waterford, an anonymised browser-based planning tool for a major UK NHS hospital, and the small static tools behind this site, the same rule keeps showing up: design the room for fast, unforgiving contact with reality.

---

### The room nobody designed

In June 2019, writing about how crisis decisions actually fail inside government, Dominic Cummings put his finger on a blind spot that applies just as cleanly to architecture practices, developers, and start-ups:

> “There has clearly been no attempt to learn from our best examples about how to use the room as a tool.” — Dominic Cummings, June 2019

Walk into a typical council planning chamber, a hospital project review, or a commercial design crit. A dozen people sit around a heavy table looking at static PDFs frozen three weeks earlier. Screens hang on the wall as an afterthought. Half the room is answering email; the other half is debating a number nobody in the room can recalculate live. If someone asks *"What happens to walking times if we swap outpatients with diagnostics?"*, the answer arrives next Thursday as a revised slide deck.

Compare that to Bret Victor’s description of [Dynamicland]{.glossary definition="Bret Victor's experimental communal computing environment in which physical objects, paper, and projections turn the entire room into a shared, live workspace." meta="Spatial Computing" source="Bret Victor, Dynamicland" extra="Built on the premise that computation should support people thinking together around a table rather than isolating them behind individual screens."}: *"people work inside a tool."* Live models, tolerances, calculations, drawings, and constraints sit in plain sight at once, manipulated directly by the people who actually carry the consequence of getting them wrong.

It is not a futuristic fantasy. It is just the oldest craft habit on earth — the carpenter’s bench, the model shop, the pinned-up wall — wired properly for modern computing.

---

### Proof at full scale: turning a static hospital model into a live room

Over the past few months I helped build a live planning tool for a major UK NHS hospital redevelopment (~85,000 m² of departmental space). *(Details are kept anonymised here pending formal clearance.)*

Traditionally, testing where clinical departments belong is a slow relay race. Someone moves a block in Revit. Someone exports a static PDF. Someone else checks the area schedule in a spreadsheet. Weeks vanish between a question asked around the table and an answer everyone trusts.

We compressed that loop into a single browser page reading directly from the Revit model:

- One-click lean export: a custom [pyRevit]{.glossary definition="A rapid prototyping and scripting environment for Autodesk Revit that lets architects build custom ribbon tools and exporters in Python directly inside the live model." meta="AEC Tooling" extra="Used here to extract department blocks, hospital streets, lifts, and rooms straight into a single self-contained HTML file."} add-in exports the whole model into a self-contained HTML file — trimmed from 21 MB down to roughly 12 MB with zero loss of the geometry the team actually uses. Every export reads fresh from the model; nothing stale gets carried over.
- Automated geometry hygiene: 659 room outlines that came out of Revit with a missing corner are repaired automatically back to right angles, so floor plans stop lying to the eye.
- Live massing and brief checks: designers move, resize, swap, and cut department blocks directly in 2D plan per level. Saved options check themselves instantaneously against the [Schedule of Accommodation]{.glossary definition="The formal spatial brief in healthcare and public buildings specifying every required room, department, and target floor area in square metres." meta="Healthcare Brief" extra="Live comparison flags shortfalls of 10% or more, or at least 250 m², the instant a layout option changes."} — flagging shortfalls of 10% or more, or at least 250 m², the second a block changes.
- Real movement, not wishful lines: door-to-door routes follow the centre of circulation and never pass through walls. Floor-to-floor routes ride lifts timed at 1.6 m/s with a 30-second wait and 10 seconds for doors. Multi-user routes run side by side in separate 0.7 m lanes. Room adjacency checks score every pair plainly: *adjacent* (≤8 m), *near* (≤20 m), or *far* (>20 m).
- Animated journeys & congestion: teams play journeys at 1× to 40× real time in 3D, axonometric, or plan view, alongside corridor heatmaps incorporating patient, visitor, staff, emergency, escort, and automated guided vehicle speeds.
- Drawing output on the spot: one button produces vector PDF, SVG, and PNG sheets — whole-floor A1 plans fixed at 1:500, wing plans at 1:200, and route reports ready for review.
- Multiplayer presence: live cursors in plan and 3D mean when one person drags a block, everyone else watches it move, with concurrent edits merged safely and backed up.

None of that required turning the architects into software engineers or adding three project managers. It turned a dead archive into a shared instrument. When a clinician asks a spatial question, the room answers it in seconds — *while everyone is still looking at the same floor.*

---

### Proof in stone: gravity as a verifier

The exact same law governs a tiny project built with bare hands.

In July 2026 I tutored a dry-stone [Moongate](/projects/01-moongate.html) workshop in Waterford, Ireland as part of [EASA Seanchaí]{.glossary definition="The 46th European Architecture Students Assembly, held in Waterford, Ireland in July 2026, centred on storytelling, locality, and hands-on making." meta="Assembly" source="Waterford, Ireland · July 2026" extra="Dry-stone circular arch built without mortar as a quiet freestanding threshold."} (documented alongside participating works in *type.ie*’s [*How Stories Take Place*](https://www.type.ie/blog/how-stories-take-place)). There was no mortar, no slide deck, and no steering committee.

In dry-stone walling, feedback is immediate and physical. Tilt a face stone two millimetres off bed or fudge a hearting joint, and the arch tells you within ten minutes. Gravity refuses to participate in corporate optimism. Every correction happens right there in the ring, by the people holding the stone.

Hospital adjacency software and freestanding stone arches look worlds apart on a portfolio grid. Under the surface they are the same discipline: shorten the distance between a decision and its consequences.

---

### Where AI belongs in places that design

Most commentary about AI in architecture and design gets distracted by spectacle — rendering imaginary facades faster than anyone asked for them. That treats AI as a replacement for taste, when the actual bottleneck inside almost every studio is latency, admin, and unexamined geometry.

If you keep Boyd’s sequence intact, AI empowers a small physical room to behave like a much larger one *without adding a single extra communication channel*:

1. Keep the room small. Coordination links grow as *n*(*n* − 1)/2. Five people generate 10 channels; fifty generate 1,225. Adding ten people to move faster usually slows the work down — a mechanism unpacked at length in [The Five-Person Rule](/posts/2026-12-21-the-five-person-rule.html).
2. Let machines eat the relay race. Automation should wipe out manual exports, area-schedule reconciliation, broken polygons, repetitive variation logs, and boilerplate code — returning afternoons to people thinking around a table with models, trace, and real constraints.
3. Never outsource judgement. Models can calculate a walking time or draft a function. They cannot stand on a muddy site, weigh competing human trade-offs, or take moral responsibility when concrete gets poured.
4. Build owned, quiet tools. This very website follows the same instinct: plain Markdown compiled into static HTML via Hakyll, zero trackers, zero lock-in, warm archival reading comfort, and a small GitHub-backed browser CMS so publishing takes seconds. Heavy platforms tax attention; sharp, minimal tools disappear into the work.
5. Ground conviction in feedback. Building anything uncertain asks for steady belief before proof arrives — the thread explored in [Faith](/posts/2026-12-20-faith-in-the-unseen.html) — paired with the honesty to update the instant the wall leans or the numbers come up short.

---

### The manifesto in practice

We do not have a shortage of intelligence, software licences, or policy white papers. We have a shortage of well-designed rooms — physical and digital — where a small group of high-trust people can see reality clearly, test options in real time, and ship work that holds up in weather.

Put the right people in the room. Anchor them to honest ideas and hard verifiers. Then hand them sharp machines.

Everything else is noise.
