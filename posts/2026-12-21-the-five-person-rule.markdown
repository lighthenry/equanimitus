---
title: The Five-Person Rule
date: 2026-12-21
---

Why Tiny Shielded Teams Beat Committees
=======================================

When a large organisation realises it is losing to physics, competitors, or its own calendar, it reaches for the same sedative: hire forty more people, stand up a steering committee, install a programme office to track the slippage, and call the wreckage “investing in execution.”

That reflex is arithmetically backwards.

Communication links scale as *n*(*n* − 1)/2, breakthroughs sit in the far right tail of human variance, and bureaucracies routinely confuse *size of empire* with *output*. Across wartime cryptanalysis, black-project aerospace, foundational computing, nuclear engineering, and lean modern software, the winning blueprint stays remarkably stable: five to fifteen high-variance builders, shielded by one accountable leader who absorbs institutional flak, running on short feedback loops with minimal duplicated oversight.

Every extra layer added to “reduce risk” quietly raises the chance that nothing worth shipping survives the calendar.

---

### The quadratic tax on every extra seat

Spreadsheets assume linear output: if five builders deliver X, fifty deliver 10X. The spreadsheet leaves out the wires connecting the brains.

For *n* people sharing context, bilateral communication channels equal *n*(*n* − 1)/2. Add one seat and you add *n* new edges where context frays and assumptions silently rot — stealing attention straight from deep work.

| Team size (*n*) | Links: *n*(*n* − 1)/2 | vs. *n* = 5 | Archetype |
| ---: | ---: | ---: | :--- |
| 5 | 10 | 1.0× | Core cell |
| 10 | 45 | 4.5× | Two-pizza cap |
| 15 | 105 | 10.5× | Shielded unit |
| 50 | 1,225 | 122.5× | Department |
| 150 | 11,175 | 1,117.5× | Dunbar tier |
| 500 | 124,750 | 12,475.0× | Division |

Tripling a team from 5 to 15 multiplies [communication overhead]{.glossary definition="The coordination links, context-sharing effort, and friction generated inside a team. For n people sharing state, pairwise channels grow quadratically as n(n−1)/2." meta="Systems Law" extra="Adding seats adds edges far faster than it adds output, eventually forcing management layers to absorb friction."} by 10.5×. Growing to 50 multiplies those edges by 122.5×. At 500, nobody can hold 124,750 channels, so the organisation bolts on middle managers, status syncs, and slide decks — spending its energy fighting internal friction while appearing *responsible* right up until the deadline slips.

In *The Mythical Man-Month* (1975), Fred Brooks gave software its most violated law:

> “Adding manpower to a late software project makes it later.” — Fred Brooks, *The Mythical Man-Month* (1975)

The drag bites immediately. In an empirical Lego-building study by Staats, Milkman, and Fox, two-person teams finished in 36 minutes while four-person teams took 52 minutes — 44% slower, and twice as overconfident about how fast they were moving. Add social loafing: extending Ringelmann’s rope-pulling work, Bibb Latané measured individual effort falling to 82% with one partner and 74% with five. Accountability dissolves into the gaps between seats.

Robin Dunbar (1992/93) mapped nested human relationship limits around roughly 150 ties, with tighter layers near 5, 15, 50, and 150 — [Dunbar’s Number]{.glossary definition="Robin Dunbar's cognitive estimate (~150) for the number of stable social relationships a human can maintain, with tighter inner bands near 5, 15, and 50." meta="Anthropology" source="Robin Dunbar (1992/93); 2021 Bayesian reanalysis caveat" extra="A 2021 reanalysis found much wider statistical confidence intervals around 150 than pop-management writing admits — the directional penalty holds, even if the exact integers are not magic."}. One caveat worth respecting: a 2021 Bayesian reanalysis found far wider uncertainty intervals around 150 than popular management lore admits. Do not treat 150 as a biological law; simply notice that once a working group passes roughly fifteen people, shared mental models fracture into procedure.

Jeff Bezos dismissed the reflex for endless alignment with four blunt words when asked if his two-pizza teams should communicate more:

> “No, communication is terrible!” — Jeff Bezos

Cross-team chatter is a tax paid in shipping time. Cut the wires until the builders can see the machine and fix it directly.

---

### Why incumbents hire bloat anyway

If quadratic drag is plain arithmetic, why do intelligent executives keep adding headcount? Because institutions are run by insiders responding to internal incentives.

First, the [principal-agent problem]{.glossary definition="A misalignment where agents act to protect their own career, status, or safety rather than the principal's actual objective." meta="Incentives" extra="A bloated team often harms the firm's speed while advancing the manager's title and budget."}: solving a hard problem with five builders helps the organisation, while running a 120-person department promotes the executive. Deleting layers reads like self-demotion, so rational managers accumulate headcount, deputies, and sign-off rights.

Second, [Goodhart’s Law]{.glossary definition="When a measure becomes a target, it ceases to be a good measure — people optimise the proxy instead of the underlying outcome." meta="Systems Law" extra="Once headcount or budget signals 'priority', teams optimise team size rather than shipped reality."}: once headcount and budget become proxies for priority, insiders optimise the proxy. Fifty names on a slide looks serious; five people working off two pages looks dangerously exposed.

Third, blame dilution: committees rarely optimise for the right answer. They ensure no single signature sits next to a failure.

Breakthrough teams invert all three, concentrating authority, accountability, and upside inside a room too small to hide behind presentation decks.

---

### Kelly Johnson and the architecture of subtraction

Kelly Johnson built Lockheed’s [Skunk Works]{.glossary definition="Lockheed's insulated Advanced Development Programs unit founded under Kelly Johnson, governed by 14 austere rules stripping reporting overhead and granting direct engineering authority." meta="Case Study" source="Kelly Johnson, Skunk Works 14 Rules" extra="Delivered the XP-80 in 143 days, the U-2 in ~8 months, and the Mach 3.2 A-12/SR-71." } by stripping aerospace down to physics and ownership. His 14 Rules read like an assault on corporate habit: cut headcount to 10–25% of normal; grant genuine programme authority; sever pay from headcount supervised; keep builders attached through flight-testing to tighten feedback loops; minimise paperwork; and report specification exceptions upfront and honestly.

> “A concentration of a few good people solving problems far in advance — and at a fraction of the cost.” — Kelly Johnson

The receipts still embarrass modern schedules:

- [XP-80]{.glossary definition="Lockheed's first operational jet fighter prototype, designed and flown in 143 days under Kelly Johnson during WWII." meta="Aerospace" source="Skunk Works (1943)" extra="Completed seven days ahead of schedule by a tiny insulated engineering room."} (1943): First jet prototype completed in 143 days, seven days ahead of schedule (core team famously cited as 23 engineers; broader rosters including support reached 128 — either number overwhelms conventional aerospace).
- [U-2]{.glossary definition="High-altitude reconnaissance aircraft conceived, built, and flown in roughly eight months by Lockheed's Skunk Works." meta="Aerospace" source="Skunk Works (1955)" extra="Proved speed comes from short reporting chains rather than relaxed physics."}: Roughly eight months from approval to first flight in August 1955.
- [A-12 / SR-71]{.glossary definition="Mach 3.2 strategic reconnaissance aircraft operating near the edge of thermal and metallurgical limits, first flown in 1962 and 1964." meta="Aerospace" source="Skunk Works (1962–64)" extra="Built largely from titanium procured through shell companies."}: First flights in April 1962 and December 1964 — cruising at Mach 3.2, built largely from titanium procured through shell companies.

Johnson’s successor, Ben Rich, distilled the ethos into seven words:

> “Be quick, be quiet, be on time.” — Ben Rich

When an airframe glows at Mach 3.2, reality grades your homework without consulting a steering committee.

---

### Four signatories, twenty clerks, and a red sticker

Do not caricature the five-person rule as five geniuses sealed in a basement. Winning operations pair a tiny decision core with lean support machinery.

At Bletchley Park, [Hut 8]{.glossary definition="The Bletchley Park cryptanalysis section led by Alan Turing dedicated to breaking the German Kriegsmarine (naval) Enigma cipher." meta="WWII Intelligence" source="Bletchley Park" extra="Demonstrated how a tiny technical core backed by disciplined operational machinery outpaces bureaucracy."} attacked naval Enigma under Alan Turing alongside Hugh Alexander, Joan Clarke, Gordon Welchman, and Stuart Milner-Barry — backed by a wider workforce running over 200 Bombes around the clock.

> “If anyone was indispensable to Hut 8, it was Turing.” — Hugh Alexander

On 21 October 1941, Turing, Welchman, Alexander, and Milner-Barry bypassed their own leadership and sent a direct letter (`HW 1/155`) to Winston Churchill asking for twenty clerks and twenty typists so mathematicians could stop losing hours to manual triage.

Churchill responded the next day, 22 October 1941, with a red sticker:

> “ACTION THIS DAY. Make sure they have all they want on extreme priority and report to me that this has been done.” — Winston Churchill, 22 October 1941

Slogans are cheap. A 24-hour executive shield willing to break protocol over twenty clerks is what keeps real work moving.

---

### Fund people, not projects

Computing followed the same pattern. J. C. R. Licklider laid out the vision in *Man-Computer Symbiosis* (1960) and *The Intergalactic Computer Network* (1963). Bob Taylor executed it — running ARPA (1965–69), where three incompatible terminals in his office sparked ARPANET, and then leading [Xerox PARC’s]{.glossary definition="Palo Alto Research Center, whose Computer Science Laboratory under Bob Taylor invented much of modern personal computing in the 1970s." meta="Research Lab" source="1970–83" extra="Its 1983 walkout showed that even extraordinary rooms fail when headquarters breaks the shield."} Computer Science Laboratory (1970–83).

In 1968, Licklider and Taylor wrote plainly:

> “Take any problem worthy of the name, and you find only a few people who can contribute effectively to its solution.” — J. C. R. Licklider & Bob Taylor, 1968

Inside PARC, Taylor shielded a compact group from quarterly corporate theatre and ran beanbag “Dealer” meetings where ideas faced blunt technical scrutiny regardless of rank. Out came the [Alto]{.glossary definition="Xerox PARC's pioneering 1973 personal computer featuring a graphical user interface, mouse, and bitmapped vertical display." meta="Computing" source="Xerox PARC (1973)"}, [Ethernet]{.glossary definition="Local-area networking protocol invented at Xerox PARC in 1973 by Bob Metcalfe and David Boggs." meta="Computing" source="Xerox PARC (1973)"}, the laser printer, Bravo, and SuperPaint. And notice how it ended: PARC did not run out of talent. Xerox broke the shield and fumbled commercialisation, triggering the 1983 walkout to DEC’s Systems Research Center.

---

### Project Y and the anti-silo colloquium

What about engineering programmes so vast they demand thousands of hands?

Los Alamos ([Project Y]{.glossary definition="The Manhattan Project's weapons design laboratory at Los Alamos, New Mexico (1943–45), led scientifically by Robert Oppenheimer." meta="Case Study" source="Los Alamos (1943–45)" extra="Grew to ~6,000 residents while keeping core scientific judgment inside fast working groups."}) opened in January 1943, ran roughly 27 months to the Trinity test on 16 July 1945, and grew to around 6,000 residents. That does not refute the five-person rule; it demonstrates how to scale around it without poisoning the core.

General Leslie Groves wrapped logistics, housing, and procurement inside a protective administrative shield. Inside the wire, Robert Oppenheimer resisted strict compartmentalised silos by holding a weekly [Colloquium]{.glossary definition="Oppenheimer's weekly cross-group seminar at Los Alamos forcing separate physics and engineering cells to share raw realities face-to-face." meta="Ritual" source="Los Alamos (1943–45)" extra="Built specifically to defeat compartmentalised silos and stale assumptions."}, forcing small working groups to share raw technical reality face-to-face before wrong assumptions hardened into months of wasted machining.

> “A planning committee of seventeen people could not act.” — Robert Oppenheimer

---

### High-variance talent and calibration

Dominic Cummings spent years pressing these historical patterns into British public life — from his October 2013 paper, to his 2019 essays on tail selection, to his January 2020 call for *“weirdos and misfits with odd skills.”*

Conventional recruitment optimises for comfortable meetings: polished credentials, predictable interviews, low variance. Where outcomes follow heavy-tailed distributions, a slightly tidier average buys very little. Breakthrough rooms need [high-variance talent]{.glossary definition="People with unusual cognitive range, obsessive curiosity, and willingness to challenge consensus — trading social predictability for far higher upside on hard problems." meta="Talent" extra="Pairs badly with consensus hiring; requires calibration against reality so unconventional instinct does not drift into hubris."} — paired ruthlessly with [calibration]{.glossary definition="The discipline of checking forecasts and intuitions continuously against actual outcomes so confidence tracks accuracy." meta="Epistemology" extra="Uncalibrated high-variance talent drifts into overconfidence; calibration keeps it moored to reality."}. Uncalibrated misfits become a cult. Calibrated misfits wired straight to unforgiving feedback loops move frontiers.

Be honest about the boundary, too. Shrinking a mediocre team from fifty to five does not manufacture an SR-71; you just fail sooner with fewer witnesses. Small size multiplies variance, shielding, and feedback speed — it never replaces them. And once the task shifts from *discovery and build* to *repetitive physical logistics*, you scale operations *outside* the core, just as Groves separated the mesa town from the physics cells.

---

### Six rules for building a small cell today

Modern software and AI-assisted tools make the old excuse — *“we need fifty people for the boilerplate”* — thinner by the quarter. Even before today’s coding agents, WhatsApp reached a \$19 billion acquisition with roughly 55 people. On an architectural or design project, a tiny team armed with sharp, owned software can now absorb the coordination surface that once demanded an entire back office — as explored in [The Room as a Tool](/posts/2026-12-22-the-room-as-a-tool.html).

If you want one working cell inside a slow organisation, start with six austere rules:

1. Assign one executive shield — one decision-maker with real authority who absorbs flak and signs *Action This Day* when the cell hits a wall.
2. Pay for outcomes, never headcount — sever title and reward from empire size.
3. Ban standing committees — replace status decks with one living specification holding open risks and binding trade-offs.
4. Fund with a kill-switch, not a Gantt chart — tie runway to falsifiable milestones; shut down what fails instead of keeping zombie teams alive.
5. Mandate raw truth-telling — bad news travels immediately, rank buys zero immunity in review, and exceptions are declared upfront.
6. Automate glue work before hiring — add person number six only when the pain of going without decisively outweighs five new communication edges in the room.

Shrink the cell. Shield the room. Measure reality honestly.
