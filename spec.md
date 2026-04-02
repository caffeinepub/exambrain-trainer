# Ultimath AI Calculator

## Current State
- Parts 1-5 live: Calculator, Batch, Finance, Date, AI Tutor, Rough Work Auditor (🔍 Audit), Anti-Calculator Trainer (⚡ No-Calc)
- App.tsx manages view state: "math" | "batch" | "finance" | "date" | "ai" | "audit" | "train"
- Launcher grid shows 7 tiles (2-column grid, last row has one tile)
- AntiCalculator.tsx and RoughWorkAuditor.tsx exist as separate components receiving `theme` prop
- BYOK stored in localStorage, provider/model auto-detected (Gemini, Groq, OpenAI, Anthropic)
- Gemini API: https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent
- Groq API: https://api.groq.com/openai/v1/chat/completions (model: llama-3.3-70b-versatile)

## Requested Changes (Diff)

### Add
- New file: `src/frontend/src/ApproximationEngine.tsx` — Part 6 Approximation Engine (MCQ Mode)
- New view `"approx"` added to App.tsx view type union
- New launcher tile: `{ icon: "🎯", label: "MCQ Approx", v: "approx" }` added to launcher grid
- New route: `{view === "approx" && <ApproximationEngine theme={theme} />}` in App.tsx

### Modify
- App.tsx: extend view union type to include `"approx"`, add tile to launcher, add render branch

### Remove
- Nothing

## Implementation Plan

### ApproximationEngine.tsx

The Approximation Engine helps students eliminate MCQ options without computing exactly.

**Input area:**
- Large multi-line textarea for the question/expression
- 4 option input fields labeled A, B, C, D (single-line each)
- One "Find Shortcut" button
- Optional: single toggle for "Show working" (default on)

**AI Prompt Architecture:**
System prompt must enforce:
1. NEVER compute the exact answer
2. Always use estimation/elimination — find the range the answer lives in, not the precise value
3. Output ALWAYS in this exact structure:
   - **Strategy** (one-line pill tag): e.g. "Identity Recognition" / "Order of Magnitude" / "Boundary Estimation" / "Symmetry" / "Dimensional Elimination"
   - **Elimination Steps** (numbered, max 5): show which options are eliminated and why, without computing
   - **Surviving Option**: "Answer is [X] because all others are eliminated" — never state the computed value
   - **Exam Tip** (one line): when to use this strategy in the real paper
   - **Time Saved**: label like "⏱ ~20 seconds saved vs. direct calculation"
4. If no MCQ options provided, treat as Anti-Calculator mode: teach approximation/estimation only
5. Respond in the same language as the question

**Conversational loop:**
- Student can follow up: "Why is B eliminated?", "What if options were different?" etc.
- Chat history maintained in component state (same pattern as AntiCalculator.tsx)
- "New Question" button clears the session

**Provider constraint:**
- Read API key from localStorage key `ultimath_api_key` (same as other components)
- Groq supported (text-only) — works fine for this feature
- Gemini supported — also fine
- If no API key, show the same "Set your API key" prompt as other components

**UI style:**
- Match Samsung One UI flat style used in other components
- Dark/light theme via `theme` prop
- Strategy badge uses a colored pill (accent color)
- Eliminated options shown with strikethrough or muted style
- Surviving option highlighted in green/accent
- Same card/panel layout as AntiCalculator.tsx for consistency
