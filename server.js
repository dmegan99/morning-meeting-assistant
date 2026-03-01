const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(express.static("public"));

const DATA_DIR = path.join(__dirname, "data");
const TRANSCRIPTS_DIR = path.join(DATA_DIR, "transcripts");
const OUTPUTS_DIR = path.join(DATA_DIR, "outputs");
const SKILLS_DIR = path.join(DATA_DIR, "skills");
const SKILL_OUTPUTS_DIR = path.join(DATA_DIR, "skill_outputs");

// Ensure directories exist
[DATA_DIR, TRANSCRIPTS_DIR, OUTPUTS_DIR, SKILLS_DIR, SKILL_OUTPUTS_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ─── API Key ───────────────────────────────────────────────
function getApiKey() {
  // Check environment variable first
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;

  // Check .env file
  const envPath = path.join(__dirname, ".env");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf-8");
    // Match exact ANTHROPIC_API_KEY= at start of line (not REACT_APP_ variant)
    const match = content.match(/^ANTHROPIC_API_KEY=(.+)$/m);
    if (match) return match[1].trim();
  }
  return null;
}

// ─── Parse VTT ─────────────────────────────────────────────
function parseVTT(content) {
  const lines = content.split("\n");
  const entries = [];
  let current = null;

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip WEBVTT header and NOTE lines
    if (trimmed === "WEBVTT" || trimmed.startsWith("NOTE")) continue;

    // Timestamp line
    if (trimmed.includes("-->")) {
      current = { time: trimmed, text: "" };
      continue;
    }

    // Speaker/text line
    if (current && trimmed) {
      current.text += (current.text ? " " : "") + trimmed;
    }

    // Empty line = end of cue
    if (!trimmed && current && current.text) {
      entries.push(current);
      current = null;
    }
  }

  // Don't forget last entry
  if (current && current.text) entries.push(current);

  // Merge consecutive lines from same speaker and deduplicate
  const merged = [];
  for (const entry of entries) {
    // Extract speaker if format is "<v Speaker Name>text</v>" or "Speaker Name: text"
    let speaker = "Unknown";
    let text = entry.text;

    const vMatch = text.match(/<v\s+([^>]+)>(.+?)(<\/v>)?$/);
    if (vMatch) {
      speaker = vMatch[1].trim();
      text = vMatch[2].trim();
    } else {
      const colonMatch = text.match(/^([^:]+):\s*(.+)$/);
      if (colonMatch && colonMatch[1].length < 40) {
        speaker = colonMatch[1].trim();
        text = colonMatch[2].trim();
      }
    }

    const last = merged[merged.length - 1];
    if (last && last.speaker === speaker) {
      // Avoid duplicating text from overlapping VTT cues
      if (!last.text.includes(text)) {
        last.text += " " + text;
      }
    } else {
      merged.push({ speaker, text });
    }
  }

  return merged
    .map((m) => `**${m.speaker}**: ${m.text}`)
    .join("\n\n");
}

// ─── Call Claude API ───────────────────────────────────────
async function callClaude(systemPrompt, userMessage) {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("No ANTHROPIC_API_KEY found. Set it in .env or as environment variable.");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 8000,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Claude API error (${response.status}): ${err}`);
  }

  const data = await response.json();
  return data.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

// ─── Read helper ───────────────────────────────────────────
function readFileOr(filePath, fallback) {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return fallback;
  }
}

// ─── Routes ────────────────────────────────────────────────

// Check if API key is configured
app.get("/api/status", (req, res) => {
  const hasKey = !!getApiKey();
  res.json({ apiKeyConfigured: hasKey });
});

// List transcript files
app.get("/api/transcripts", (req, res) => {
  try {
    const files = fs.readdirSync(TRANSCRIPTS_DIR)
      .filter((f) => f.endsWith(".vtt"))
      .map((f) => {
        const stats = fs.statSync(path.join(TRANSCRIPTS_DIR, f));
        const dateMatch = f.match(/(\d{4}-\d{2}-\d{2})/);
        return {
          filename: f,
          size: stats.size,
          modified: stats.mtime,
          date: dateMatch ? dateMatch[1] : null,
        };
      })
      .sort((a, b) => new Date(b.modified) - new Date(a.modified));
    res.json(files);
  } catch {
    res.json([]);
  }
});

// List processed outputs
app.get("/api/outputs", (req, res) => {
  try {
    const files = fs.readdirSync(OUTPUTS_DIR)
      .filter((f) => f.endsWith(".md"))
      .map((f) => {
        const stats = fs.statSync(path.join(OUTPUTS_DIR, f));
        return { filename: f, size: stats.size, modified: stats.mtime };
      })
      .sort((a, b) => new Date(b.modified) - new Date(a.modified));
    res.json(files);
  } catch {
    res.json([]);
  }
});

// Read a specific output file
app.get("/api/outputs/:filename", (req, res) => {
  const filePath = path.join(OUTPUTS_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Not found" });
  res.json({ content: fs.readFileSync(filePath, "utf-8") });
});

// Read memory file
app.get("/api/memory", (req, res) => {
  const content = readFileOr(path.join(DATA_DIR, "MEMORY.md"), "*No memory file yet*");
  res.json({ content });
});

// Read instructions file
app.get("/api/instructions", (req, res) => {
  const content = readFileOr(path.join(DATA_DIR, "Instructions.md"), "*No instructions file yet*");
  res.json({ content });
});

// Save instructions file
app.post("/api/instructions", (req, res) => {
  const { content } = req.body;
  if (typeof content !== "string") return res.status(400).json({ error: "No content provided" });
  try {
    fs.writeFileSync(path.join(DATA_DIR, "Instructions.md"), content);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Read meeting log
app.get("/api/log", (req, res) => {
  const content = readFileOr(path.join(DATA_DIR, "meeting_log.md"), "*No meeting log yet*");
  res.json({ content });
});

// ─── Skills Routes ─────────────────────────────────────────

const SKILL_STATE_FILE = path.join(SKILLS_DIR, "state.json");

function getSkillState() {
  try { return JSON.parse(fs.readFileSync(SKILL_STATE_FILE, "utf-8")); }
  catch {
    // Initialize state from skill files
    const state = {};
    try {
      fs.readdirSync(SKILLS_DIR).filter(f => f.endsWith(".md")).forEach(f => {
        const id = f.replace(".md", "");
        state[id] = { enabled: false };
      });
    } catch {}
    saveSkillState(state);
    return state;
  }
}

function saveSkillState(state) {
  fs.writeFileSync(SKILL_STATE_FILE, JSON.stringify(state, null, 2));
}

// List available skills with state
app.get("/api/skills", (req, res) => {
  try {
    const state = getSkillState();
    const files = fs.readdirSync(SKILLS_DIR)
      .filter((f) => f.endsWith(".md"))
      .map((f) => {
        const content = fs.readFileSync(path.join(SKILLS_DIR, f), "utf-8");
        const nameMatch = content.match(/^#\s+(.+)$/m);
        const purposeMatch = content.match(/## Purpose\s*\n([\s\S]*?)(?=\n##|\n$)/);
        const id = f.replace(".md", "");
        return {
          id,
          filename: f,
          name: nameMatch ? nameMatch[1].trim() : id,
          purpose: purposeMatch ? purposeMatch[1].trim().split("\n")[0] : "",
          enabled: state[id] ? state[id].enabled : false,
        };
      });
    res.json(files);
  } catch {
    res.json([]);
  }
});

// Toggle a skill
app.post("/api/skills/:id/toggle", (req, res) => {
  const state = getSkillState();
  if (!state[req.params.id]) state[req.params.id] = { enabled: false };
  state[req.params.id].enabled = !state[req.params.id].enabled;
  saveSkillState(state);
  res.json({ success: true, enabled: state[req.params.id].enabled });
});

// Read a skill
app.get("/api/skills/:id", (req, res) => {
  const filePath = path.join(SKILLS_DIR, req.params.id + ".md");
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Not found" });
  res.json({ content: fs.readFileSync(filePath, "utf-8") });
});

// Save a skill
app.post("/api/skills/:id", (req, res) => {
  const { content } = req.body;
  if (typeof content !== "string") return res.status(400).json({ error: "No content" });
  try {
    fs.writeFileSync(path.join(SKILLS_DIR, req.params.id + ".md"), content);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List skill outputs (for weekly digests, investment memos generated automatically)
app.get("/api/skill_outputs", (req, res) => {
  try {
    const files = fs.readdirSync(SKILL_OUTPUTS_DIR)
      .filter((f) => f.endsWith(".md"))
      .map((f) => {
        const stats = fs.statSync(path.join(SKILL_OUTPUTS_DIR, f));
        return { filename: f, size: stats.size, modified: stats.mtime };
      })
      .sort((a, b) => new Date(b.modified) - new Date(a.modified));
    res.json(files);
  } catch {
    res.json([]);
  }
});

// Read a skill output
app.get("/api/skill_outputs/:filename", (req, res) => {
  const filePath = path.join(SKILL_OUTPUTS_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Not found" });
  res.json({ content: fs.readFileSync(filePath, "utf-8") });
});

// Get enabled skill instructions for injection into processing
function getEnabledSkillInstructions() {
  const state = getSkillState();
  let instructions = "";
  try {
    fs.readdirSync(SKILLS_DIR).filter(f => f.endsWith(".md")).forEach(f => {
      const id = f.replace(".md", "");
      if (state[id] && state[id].enabled) {
        const content = fs.readFileSync(path.join(SKILLS_DIR, f), "utf-8");
        instructions += `\n\n### Enabled Skill: ${id}\n${content}`;
      }
    });
  } catch {}
  return instructions;
}

// Check if a date is a Friday
function isFriday(dateStr) {
  const d = new Date(dateStr + "T12:00:00Z");
  return d.getUTCDay() === 5;
}

// ─── Connector Routes ──────────────────────────────────────

const CONNECTORS_DIR = path.join(DATA_DIR, "connectors");
const CONNECTOR_STATE_FILE = path.join(CONNECTORS_DIR, "state.json");

function getConnectorState() {
  try { return JSON.parse(fs.readFileSync(CONNECTOR_STATE_FILE, "utf-8")); }
  catch { return {}; }
}

function saveConnectorState(state) {
  fs.writeFileSync(CONNECTOR_STATE_FILE, JSON.stringify(state, null, 2));
}

// List connectors with state
app.get("/api/connectors", (req, res) => {
  res.json(getConnectorState());
});

// Toggle a connector
app.post("/api/connectors/:id/toggle", (req, res) => {
  const state = getConnectorState();
  if (!state[req.params.id]) return res.status(404).json({ error: "Unknown connector" });
  state[req.params.id].enabled = !state[req.params.id].enabled;
  saveConnectorState(state);
  res.json({ success: true, enabled: state[req.params.id].enabled });
});

// Get connector content (for feeding into prompts)
function getConnectorData(connectorId, tickers) {
  const dir = path.join(CONNECTORS_DIR, connectorId);
  if (!fs.existsSync(dir)) return "";

  if (connectorId === "bloomberg") {
    try {
      const prices = JSON.parse(fs.readFileSync(path.join(dir, "prices.json"), "utf-8"));
      let out = "## Bloomberg Price Data\n\n";
      // Include chart references for relevant tickers
      if (tickers && tickers.length > 0) {
        out += "### Price Charts\n";
        tickers.forEach(t => {
          if (prices.monthly[t]) {
            const daily = prices.daily;
            const latestIdx = daily.dates.length - 1;
            const latestPrice = daily[t] ? daily[t][latestIdx] : "N/A";
            out += `- **${t}**: $${latestPrice} | Chart: ![${t} Chart](/charts/${t}.svg)\n`;
          }
        });
        out += "\n### Recent Daily Prices\n";
        out += "| Date | " + tickers.filter(t => prices.daily[t]).join(" | ") + " |\n";
        out += "|------|" + tickers.filter(t => prices.daily[t]).map(() => "------|").join("") + "\n";
        const daily_dates = prices.daily.dates;
        daily_dates.forEach((d, i) => {
          const vals = tickers.filter(t => prices.daily[t]).map(t => `$${prices.daily[t][i]}`);
          out += `| ${d} | ${vals.join(" | ")} |\n`;
        });
      }
      return out;
    } catch { return ""; }
  }

  // For irnet and broker_research, return all markdown files
  try {
    const files = fs.readdirSync(dir).filter(f => f.endsWith(".md")).sort();
    return files.map(f => {
      const content = fs.readFileSync(path.join(dir, f), "utf-8");
      return `---\n### ${f}\n${content}`;
    }).join("\n\n");
  } catch { return ""; }
}

// Extract tickers from transcript text
function extractTickers(text) {
  const known = ["NVDA","MSFT","META","AAPL","AMZN","GOOGL","AMD","LLY","AMGN","CEG","VRT","ETN","ARM","CAT","NVO","SPY"];
  const companyMap = {
    "nvidia": "NVDA", "microsoft": "MSFT", "meta": "META", "apple": "AAPL",
    "amazon": "AMZN", "alphabet": "GOOGL", "google": "GOOGL", "lilly": "LLY",
    "eli lilly": "LLY", "amgen": "AMGN", "constellation": "CEG", "vertiv": "VRT",
    "eaton": "ETN", "caterpillar": "CAT", "novo": "NVO", "novo nordisk": "NVO"
  };
  const found = new Set();
  const upper = text.toUpperCase();
  known.forEach(t => { if (upper.includes(t)) found.add(t); });
  const lower = text.toLowerCase();
  Object.entries(companyMap).forEach(([name, ticker]) => {
    if (lower.includes(name)) found.add(ticker);
  });
  found.add("SPY"); // always include benchmark
  return [...found];
}

// ─── Process a transcript ──────────────────────────────────
app.post("/api/process", async (req, res) => {
  const { filename } = req.body;
  if (!filename) return res.status(400).json({ error: "No filename provided" });

  const transcriptPath = path.join(TRANSCRIPTS_DIR, filename);
  if (!fs.existsSync(transcriptPath)) {
    return res.status(404).json({ error: "Transcript file not found" });
  }

  try {
    // Read all inputs
    const rawVTT = fs.readFileSync(transcriptPath, "utf-8");
    const parsedTranscript = parseVTT(rawVTT);
    const instructions = readFileOr(path.join(DATA_DIR, "Instructions.md"), "Process this meeting transcript.");
    const memory = readFileOr(path.join(DATA_DIR, "MEMORY.md"), "No prior memory.");
    const existingLog = readFileOr(path.join(DATA_DIR, "meeting_log.md"), "");

    // Extract date from filename or use today
    const dateMatch = filename.match(/(\d{4}-\d{2}-\d{2})/);
    const meetingDate = dateMatch ? dateMatch[1] : new Date().toISOString().split("T")[0];

    // Gather connector data if enabled
    const connState = getConnectorState();
    const tickers = extractTickers(parsedTranscript);
    let connectorContext = "";
    let connectorOutputInstructions = "";
    
    if (connState.bloomberg && connState.bloomberg.enabled) {
      connectorContext += "\n\n## Bloomberg Data (Connected)\n" + getConnectorData("bloomberg", tickers);
      connectorOutputInstructions += `
- **Bloomberg charts**: For each company discussed, embed the price chart using this exact markdown: ![TICKER Chart](/charts/TICKER.svg) — place it inline near where the company is discussed. Also note the recent price and performance vs S&P 500.`;
    }
    if (connState.irnet && connState.irnet.enabled) {
      connectorContext += "\n\n## IRNET Internal Research (Connected)\n" + getConnectorData("irnet", tickers);
      connectorOutputInstructions += `
- **IRNET cross-references**: Where team discussion aligns with or diverges from internal research reports, note this. Cite the report author and date. Add a "## Internal Research Cross-Reference" section.`;
    }
    if (connState.broker_research && connState.broker_research.enabled) {
      connectorContext += "\n\n## Broker Research (Connected)\n" + getConnectorData("broker_research", tickers);
      connectorOutputInstructions += `
- **Broker research cross-references**: Note where team views align with or differ from sell-side consensus. Highlight contrarian signals. Add a "## Sell-Side Cross-Reference" section.`;
    }

    // Gather enabled skill instructions
    const enabledSkills = getEnabledSkillInstructions();
    let skillOutputInstructions = "";
    const skillState = getSkillState();
    
    if (skillState.action_followup && skillState.action_followup.enabled) {
      skillOutputInstructions += `
- **Action Item Follow-Up**: Include a "## Action Item Follow-Up" section at the end of the daily summary. Format it as a ready-to-send message with: New items from today (with owners), Outstanding items from prior meetings, Completed items, and Key decisions made.`;
    }
    if (skillState.investment_memo && skillState.investment_memo.enabled) {
      skillOutputInstructions += `
- **Investment Memo Flag**: If any company was discussed with significant depth (thesis, valuation, position changes), add a "## Investment Memo: [Company]" section with: thesis summary, bull/bear case, team sentiment, key metrics, and catalysts.`;
    }

    // Build the system prompt
    const systemPrompt = `${instructions}
${enabledSkills ? "\n## Enabled Skills (apply these automatically)\n" + enabledSkills : ""}

## Current Memory
${memory}
${connectorContext}

## Output Format Instructions
You must return your response in EXACTLY this format with these section markers. 
Do not use \`\`\`markdown fences. Just output the sections directly:

===DAILY_SUMMARY===
(A complete daily summary markdown document for this meeting. Include:
- Date and meeting title
- Companies discussed — with speaker attribution
- Investment themes / macro topics — with speaker attribution  
- Action items with owners
- Notable positions, changes, or disagreements
- Key quotes or strong convictions expressed
${connectorOutputInstructions}${skillOutputInstructions})

===LOG_ENTRIES===
(Structured entries to append to the running log. Format as a markdown table per category:
### Companies — YYYY-MM-DD
| Company | Speaker | Context / View |
then
### Themes — YYYY-MM-DD  
| Theme | Speaker | Notes |
then
### Action Items — YYYY-MM-DD
| Item | Owner | Due/Status |)

===CROSS_SESSION_SUMMARY===
(REWRITE the cross-session summary to reflect the CURRENT state after this session. This replaces the previous summary entirely. Keep it under 40 lines. Include:
- **Concentration Tracker**: Current AI infrastructure allocation % and trend
- **Macro Debate**: Current rates/growth tension state, key data points, who's saying what
- **Active Conviction Calls**: Who has strong views on what, with targets and track record
- **Emerging Risks**: New and evolving risks
- **Action Item Status**: Open items and whether prior items were completed
- **Key Position Changes**: Running log of trims, adds, entries, exits with dates)

===SESSION_LOG===
(New session entry to APPEND to the session log in MEMORY.md. Include:
- Session date header
- Key insights from this meeting
- Any new sentiment on companies
- Who championed or flagged what
- Recurring themes reinforced
- Any contradictions with prior sessions
- Notable shifts in team consensus)`;

    const userMessage = `Process this morning meeting transcript from ${meetingDate}:

${parsedTranscript}`;

    // Call Claude
    const response = await callClaude(systemPrompt, userMessage);

    // Parse the structured response
    const summaryMatch = response.match(/===DAILY_SUMMARY===([\s\S]*?)(?====LOG_ENTRIES===|$)/);
    const logMatch = response.match(/===LOG_ENTRIES===([\s\S]*?)(?====CROSS_SESSION_SUMMARY===|===SESSION_LOG===|$)/);
    const crossSessionMatch = response.match(/===CROSS_SESSION_SUMMARY===([\s\S]*?)(?====SESSION_LOG===|$)/);
    const sessionLogMatch = response.match(/===SESSION_LOG===([\s\S]*?)$/);

    const dailySummary = summaryMatch ? summaryMatch[1].trim() : response;
    const logEntries = logMatch ? logMatch[1].trim() : "";
    const crossSessionSummary = crossSessionMatch ? crossSessionMatch[1].trim() : "";
    const sessionLog = sessionLogMatch ? sessionLogMatch[1].trim() : "";

    // Write daily summary
    const summaryFilename = `${meetingDate}_morning_meeting.md`;
    fs.writeFileSync(path.join(OUTPUTS_DIR, summaryFilename), dailySummary);

    // Append to meeting log
    if (logEntries) {
      const logPath = path.join(DATA_DIR, "meeting_log.md");
      const currentLog = readFileOr(logPath, "# Meeting Log\n");
      fs.writeFileSync(logPath, currentLog + "\n\n" + logEntries);
    }

    // Update memory: replace cross-session summary at top, append session log at bottom
    const memoryPath = path.join(DATA_DIR, "MEMORY.md");
    let currentMemory = readFileOr(memoryPath, "");

    if (crossSessionSummary) {
      // Replace everything between "## Cross-Session Summary" and the next "---" or "## " section
      const csStart = currentMemory.indexOf("## Cross-Session Summary");
      if (csStart !== -1) {
        // Find the end of the cross-session summary section
        // Look for the next major section marker (## Tracking Patterns or --- followed by ## )
        const afterCs = currentMemory.indexOf("## Tracking Patterns", csStart);
        const sectionEnd = afterCs !== -1 ? afterCs : currentMemory.indexOf("## Session Log", csStart);
        
        if (sectionEnd !== -1) {
          currentMemory = currentMemory.substring(0, csStart) +
            "## Cross-Session Summary\n\n" + crossSessionSummary + "\n\n---\n\n" +
            currentMemory.substring(sectionEnd);
        }
      }
    }

    if (sessionLog) {
      currentMemory = currentMemory + "\n\n---\n\n" + sessionLog;
    }

    fs.writeFileSync(memoryPath, currentMemory);

    // Log to changelog
    const changelogPath = path.join(DATA_DIR, "changelog.txt");
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] Processed: ${filename} → ${summaryFilename}\n`;
    fs.appendFileSync(changelogPath, logLine);

    // Auto-generate weekly digest on Fridays if skill is enabled
    let weeklyDigestFile = null;
    if (skillState.weekly_digest && skillState.weekly_digest.enabled && isFriday(meetingDate)) {
      try {
        console.log(`Friday detected (${meetingDate}) — auto-generating weekly digest...`);
        const digestSkill = fs.readFileSync(path.join(SKILLS_DIR, "weekly_digest.md"), "utf-8");
        const updatedMemory = fs.readFileSync(memoryPath, "utf-8");
        const allSummaries = fs.readdirSync(OUTPUTS_DIR)
          .filter(f => f.endsWith(".md")).sort()
          .map(f => `### ${f}\n${fs.readFileSync(path.join(OUTPUTS_DIR, f), "utf-8")}`)
          .join("\n\n---\n\n");

        let digestConnectorCtx = "";
        if (connState.bloomberg && connState.bloomberg.enabled) {
          digestConnectorCtx += "\n" + getConnectorData("bloomberg", tickers);
        }

        const digestPrompt = `You are generating a weekly digest for an investment team.

## Skill Instructions
${digestSkill}

## Context
${instructions}

## Memory
${updatedMemory}

## All Daily Summaries
${allSummaries}
${digestConnectorCtx}`;

        const digestResponse = await callClaude(digestPrompt,
          `Generate the weekly digest for the week ending ${meetingDate}. Include Bloomberg charts if data is available.`);
        weeklyDigestFile = `${meetingDate}_weekly_digest.md`;
        fs.writeFileSync(path.join(SKILL_OUTPUTS_DIR, weeklyDigestFile), digestResponse);
        console.log(`Weekly digest saved: ${weeklyDigestFile}`);
      } catch (digestErr) {
        console.error("Weekly digest auto-generation failed:", digestErr.message);
      }
    }

    res.json({
      success: true,
      meetingDate,
      summaryFile: summaryFilename,
      summary: dailySummary,
      logEntries,
      crossSessionSummary,
      sessionLog,
      weeklyDigestFile,
    });
  } catch (err) {
    console.error("Processing error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Start ─────────────────────────────────────────────────
const PORT = process.env.PORT || 3737;
app.listen(PORT, () => {
  const hasKey = !!getApiKey();
  console.log(`
┌─────────────────────────────────────────────┐
│  Morning Meeting Assistant                  │
│  http://localhost:${PORT}                      │
│                                             │
│  API Key: ${hasKey ? "✓ Configured" : "✗ Missing — add to .env"}            │
│  Transcripts: data/transcripts/             │
│  Outputs:     data/outputs/                 │
└─────────────────────────────────────────────┘
  `);
});
