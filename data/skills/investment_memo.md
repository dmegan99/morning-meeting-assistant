# Investment Memo Generator

## Purpose
When a company has been discussed across multiple morning meetings, automatically compile a running investment thesis memo that captures the team's evolving view. This creates institutional knowledge that persists beyond any single meeting.

## Inputs
- Current MEMORY.md (for cross-session patterns and sentiment tracking)
- Meeting log (for all mentions of the target company)
- All available daily summaries (from data/outputs/)

## Trigger
This skill should be run for any company that has been mentioned in 3 or more sessions, or on demand for any company of interest.

## Output Format

### Investment Memo: [Company Name]
**Generated**: [Date] | **Based on**: [N] meeting discussions from [date range]

**Thesis Summary**: 2-3 sentence summary of the team's current investment view

**Bull Case** (attributed):
- Key arguments for owning the stock, with specific team member attribution
- Supporting data points mentioned in meetings (earnings, estimates, channel checks)

**Bear Case / Risks** (attributed):
- Key risks and concerns raised, with attribution
- Macro sensitivities, competitive threats, execution risks

**Team Sentiment**:
- Who is most bullish and why
- Who has expressed concerns and why
- Has sentiment shifted over the observation period? In which direction?

**Key Metrics Tracked**:
- What specific metrics has the team identified as important for this name?
- Latest data points for each metric (as discussed in meetings)

**Position History**:
- Current sizing (if known)
- Changes over the observation period (adds, trims, targets)

**Catalysts Ahead**:
- Upcoming events that could move the stock (earnings, data releases, regulatory)
- Team's expectations for each catalyst

**Cross-References**:
- Other portfolio names that are correlated or affected by this company's thesis
- Sector or macro themes that impact this name

## Constraints
- Only use information explicitly discussed in morning meetings
- Every claim must be attributed to the person who said it
- Note contradictions or debate — don't smooth over disagreements
- Maximum ~800 words — this is a working memo, not a research report
- Include the date range of meetings covered so readers know the freshness
