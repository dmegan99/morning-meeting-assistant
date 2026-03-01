# Morning Meeting Assistant

AI-powered transcript processor for daily investment team meetings. Drop a Teams `.vtt` transcript, click Process, and get organized notes with company tracking, speaker attribution, and accumulating memory.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Add your API key
cp .env.example .env
# Edit .env and paste your Anthropic API key

# 3. Start the server
npm start

# 4. Open in browser
# → http://localhost:3737
```

## How It Works

```
data/
├── Instructions.md              ← Instructions (edit to customize)
├── MEMORY.md              ← Accumulates insights over time (auto-updated)
├── meeting_log.md         ← Running searchable log (auto-appended)
├── changelog.txt          ← Processing audit trail
├── transcripts/           ← Drop .vtt files here
│   ├── 2026-03-01_morning_meeting.vtt
│   └── 2026-03-02_morning_meeting.vtt
└── outputs/               ← Daily summaries land here
    ├── 2026-03-01_morning_meeting.md
    └── 2026-03-02_morning_meeting.md
```

### The Loop

1. **Drop** a `.vtt` transcript into `data/transcripts/`
2. **Open** `http://localhost:3737` and click **Process**
3. **Claude reads** Instructions.md (instructions) + MEMORY.md (accumulated knowledge) + transcript
4. **Claude writes** daily summary + appends to meeting log + updates MEMORY.md
5. **Next meeting** benefits from everything learned before

### What Gets Tracked

- **Companies** — who mentioned what, sentiment, thesis evolution
- **Themes** — macro, sector, and investment themes with attribution
- **Action items** — with owners and deadlines
- **Positions** — changes, concentration, risk flags
- **Memory** — sentiment shifts, recurring debates, who champions what

## Demo

Ten sample transcripts covering two weeks of earnings season (Jan 26 – Feb 6, 2026) are included. Process them in chronological order to see the memory accumulation in action:

**Week 1 (Jan 26–30): Mega-Cap Earnings**
1. `2026-01-26` — Earnings week preview. Positioning debate. Carlos's power thesis introduced.
2. `2026-01-27` — Durable goods data. K-shaped consumer thesis emerges. Pre-Fed positioning.
3. `2026-01-28` — Fed day. Meta reports tonight. AT&T fiber data point.
4. `2026-01-29` — Meta blowout ($65-70B capex guide). GDP hot. Vertiv crushes it. Rate debate intensifies.
5. `2026-01-30` — Microsoft Azure 36% growth. Apple mixed. PCE inflation hot. Half-hedge implemented.

**Week 2 (Feb 2–6): Broadening the Thesis**
6. `2026-02-02` — ISM data. Alphabet/AMD preview. Constellation thesis approved.
7. `2026-02-03` — ISM back in expansion. Concentration hits 36%. Strategy session planned.
8. `2026-02-04` — Alphabet Cloud strong/YouTube weak. AMD beats. Amgen liver concern → trim.
9. `2026-02-05` — Lilly blowout. Strategy framework formalized (40% cap, rate triggers).
10. `2026-02-06` — Amazon $95B capex. Jobs hot. 10-year at 4.82. Two-week retrospective.

### What the Memory Tracks Over Time

By Day 10, the memory file should show:
- **Mike Torres** has been consistently bearish on rates and was proven right (4.58 → 4.82)
- **Sarah Chen** called Lilly perfectly and flagged Amgen risk early
- **Carlos Rivera's** nuclear/power thesis built from conference data → investment committee approval → position building
- **The K-shaped consumer** theme emerged on Day 2 and was confirmed across Starbucks, YouTube, Amazon
- **AI infrastructure concentration** crept from 33% to 36.8%, triggering a formal cap framework
- **Action item tracking** — Carlos's one-pager delivered, Amgen trimmed, Constellation built

## Customization

Edit `data/Instructions.md` to change:
- Participant list
- Tracking categories
- Output format preferences
- Any team-specific instructions
