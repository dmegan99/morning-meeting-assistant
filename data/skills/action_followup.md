# Action Item Follow-Up

## Purpose
Draft a professional follow-up message to the team summarizing open action items, flagging overdue items from prior meetings, and confirming completed items. Designed to be sent via email or Slack after each meeting.

## Inputs
- Latest daily summary (most recent from data/outputs/)
- Current MEMORY.md (for prior action items and completion tracking)
- Meeting log (for historical action item context)

## Output Format
Produce a ready-to-send message with this structure:

**Subject**: Morning Meeting Action Items — [Date]

**New Items from Today**:
For each action item:
- [ ] **[Owner]**: [Task description] — Due: [date if specified]

**Outstanding from Prior Meetings**:
For each open item from previous sessions:
- [ ] **[Owner]**: [Task description] — Originally assigned: [date], Status: [any known updates]

**Completed Since Last Check**:
For items that were completed (based on meeting discussion confirming delivery):
- [x] **[Owner]**: [Task description] — Completed: [date confirmed]

**Decisions Made Today**:
Bullet list of key decisions that were finalized in today's meeting (position approvals, hedge decisions, target changes, etc.)

## Constraints
- Keep it concise — no more than 20 lines for the action items
- Only include items explicitly assigned in meetings, never fabricate
- Flag items that are more than 3 days overdue
- Attribute every item to a specific person
- Professional but direct tone — no filler language
- Decisions section should be factual, not analytical
