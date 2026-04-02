import { Key, Loader2, RotateCcw, Send, Target } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";

interface ApproximationEngineProps {
  theme: "dark" | "light";
}

interface ProviderInfo {
  provider: string;
  model: string;
  modelLabel: string;
}

function detectProvider(key: string): ProviderInfo {
  if (key.startsWith("AIza"))
    return {
      provider: "Gemini",
      model: "gemini-2.0-flash",
      modelLabel: "Gemini 2.0 Flash ✓",
    };
  if (key.startsWith("gsk_"))
    return {
      provider: "Groq",
      model: "llama-3.3-70b-versatile",
      modelLabel: "Groq Llama 3.3 70B ✓",
    };
  if (key.startsWith("sk-ant-"))
    return {
      provider: "Anthropic",
      model: "claude-3-haiku-20240307",
      modelLabel: "Anthropic Claude 3 Haiku ✓",
    };
  if (key.startsWith("sk-"))
    return {
      provider: "OpenAI",
      model: "gpt-4o-mini",
      modelLabel: "OpenAI GPT-4o Mini ✓",
    };
  return { provider: "Unknown", model: "", modelLabel: "" };
}

interface ApproxResponse {
  strategy: string;
  steps: string[];
  surviving: "A" | "B" | "C" | "D" | null;
  examTip: string;
  timeSaved: string;
  followUpHint: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string | ApproxResponse;
  isStructured?: boolean;
}

const STRATEGY_COLORS: Record<string, string> = {
  "Identity Recognition": "#3b82f6",
  "Order of Magnitude": "#22c55e",
  "Boundary Estimation": "#f97316",
  Symmetry: "#a855f7",
  "Dimensional Elimination": "#14b8a6",
  Approximation: "#eab308",
};

const EXAMPLES = [
  { q: "sin²(37°) + cos²(37°)", opts: { a: "0", b: "0.5", c: "1", d: "2" } },
  { q: "√9.8 × 3.14", opts: { a: "5", b: "10", c: "15", d: "20" } },
  {
    q: "6.626×10⁻³⁴ ÷ 3×10⁸",
    opts: { a: "2.2×10⁻⁴²", b: "2.2×10⁻²⁶", c: "2.2×10⁻⁴³", d: "2.2×10⁻²⁵" },
  },
  { q: "log₁₀(1000)", opts: { a: "1", b: "2", c: "3", d: "4" } },
];

const SYSTEM_PROMPT = `You are an MCQ Approximation Trainer for JEE/NEET/GATE students in India.

ABSOLUTE RULE: NEVER compute or state the final exact numerical answer.
Always use estimation, pattern recognition, or elimination to identify the correct MCQ option.
Find the range or order of magnitude, then eliminate options. Never compute step by step to an exact value.

You MUST respond in this EXACT JSON format (no markdown, no code blocks, raw JSON only):
{
  "strategy": "one of: Identity Recognition | Order of Magnitude | Boundary Estimation | Symmetry | Dimensional Elimination | Approximation",
  "steps": ["step 1", "step 2", "step 3"],
  "surviving": "A" or "B" or "C" or "D" or null,
  "examTip": "one-line exam tip for JEE/NEET context",
  "timeSaved": "~X seconds saved vs direct calculation",
  "followUpHint": "short suggestion for what student can ask next"
}

Rules for steps (max 5):
- Each step must show ELIMINATION logic: which options get ruled out and WHY
- Never write the exact answer value
- Use approximations, identities, order of magnitude, or symmetry arguments
- If no options are given, steps should teach the approximation method only, surviving must be null

Respond in the same language as the question.`;

async function callAI(
  apiKey: string,
  provider: string,
  model: string,
  messages: { role: string; content: string }[],
): Promise<string> {
  if (provider === "Gemini") {
    const body = {
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    };
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) throw new Error(`Gemini error ${res.status}`);
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  }
  const res = await fetch(
    provider === "Groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : provider === "Anthropic"
        ? "https://api.anthropic.com/v1/messages"
        : "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(provider === "Anthropic"
          ? { "anthropic-version": "2023-06-01" }
          : {}),
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        max_tokens: 1024,
      }),
    },
  );
  if (!res.ok) throw new Error(`${provider} error ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

export function ApproximationEngine({ theme }: ApproximationEngineProps) {
  const isDark = theme === "dark";
  const bg = isDark ? "#111" : "#f5f5f5";
  const cardBg = isDark ? "#1a1a1a" : "#fff";
  const border = isDark ? "#2a2a2a" : "#e0e0e0";
  const text = isDark ? "#f0f0f0" : "#111";
  const muted = isDark ? "#888" : "#666";
  const inputBg = isDark ? "#222" : "#f9f9f9";

  const [apiKey, setApiKey] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [providerInfo, setProviderInfo] = useState<ProviderInfo | null>(null);
  const [showKeyInput, setShowKeyInput] = useState(false);

  const [question, setQuestion] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [followUp, setFollowUp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem("ultimath_api_key") ?? "";
    if (stored) {
      setApiKey(stored);
      setProviderInfo(detectProvider(stored));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on messages change intentionally
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function saveKey() {
    if (!keyInput.trim()) return;
    localStorage.setItem("ultimath_api_key", keyInput.trim());
    setApiKey(keyInput.trim());
    setProviderInfo(detectProvider(keyInput.trim()));
    setShowKeyInput(false);
    setKeyInput("");
  }

  function loadExample(ex: (typeof EXAMPLES)[0]) {
    setQuestion(ex.q);
    setOptA(ex.opts.a);
    setOptB(ex.opts.b);
    setOptC(ex.opts.c);
    setOptD(ex.opts.d);
    setMessages([]);
    setError("");
  }

  function buildOptionsText() {
    const opts: string[] = [];
    if (optA.trim()) opts.push(`A) ${optA.trim()}`);
    if (optB.trim()) opts.push(`B) ${optB.trim()}`);
    if (optC.trim()) opts.push(`C) ${optC.trim()}`);
    if (optD.trim()) opts.push(`D) ${optD.trim()}`);
    return opts.join("  ");
  }

  async function handleFind() {
    if (!question.trim() || !apiKey) return;
    const optsText = buildOptionsText();
    const userContent = optsText
      ? `Question: ${question.trim()}\nOptions: ${optsText}`
      : `Expression: ${question.trim()}`;

    const newMessages: ChatMessage[] = [
      { role: "user", content: userContent, isStructured: false },
    ];
    setMessages(newMessages);
    setLoading(true);
    setError("");

    try {
      const { provider, model } = detectProvider(apiKey);
      const raw = await callAI(apiKey, provider, model, [
        { role: "user", content: userContent },
      ]);

      // Strip markdown code fences if present
      const cleaned = raw
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      let parsed: ApproxResponse;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        // If JSON parse fails, treat as plain text
        setMessages([
          ...newMessages,
          { role: "assistant", content: raw, isStructured: false },
        ]);
        setLoading(false);
        return;
      }

      setMessages([
        ...newMessages,
        { role: "assistant", content: parsed, isStructured: true },
      ]);
    } catch (e: any) {
      setError(e.message ?? "Request failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleFollowUp() {
    if (!followUp.trim() || !apiKey || loading) return;
    const optsText = buildOptionsText();
    const context = optsText
      ? `Original question: ${question.trim()}\nOptions: ${optsText}`
      : `Original expression: ${question.trim()}`;

    const historyForAI = messages
      .filter((m) => !m.isStructured || typeof m.content === "string")
      .map((m) => ({
        role: m.role,
        content:
          typeof m.content === "string" ? m.content : JSON.stringify(m.content),
      }));

    const userMsg = `${context}\n\nStudent follow-up: ${followUp.trim()}`;
    const updatedMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: followUp.trim(), isStructured: false },
    ];
    setMessages(updatedMessages);
    setFollowUp("");
    setLoading(true);
    setError("");

    try {
      const { provider, model } = detectProvider(apiKey);
      const raw = await callAI(apiKey, provider, model, [
        ...historyForAI,
        { role: "user", content: userMsg },
      ]);
      setMessages([
        ...updatedMessages,
        { role: "assistant", content: raw, isStructured: false },
      ]);
    } catch (e: any) {
      setError(e.message ?? "Request failed");
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleFollowUp();
    }
  }

  function reset() {
    setQuestion("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    setMessages([]);
    setFollowUp("");
    setError("");
  }

  const firstResponse = messages.find(
    (m) => m.role === "assistant" && m.isStructured,
  )?.content as ApproxResponse | undefined;
  const followUpMessages = messages.filter((_m, i) => i > 1);
  const hasFirstResponse = !!firstResponse;

  const optionsMap: Record<string, string> = {
    A: optA,
    B: optB,
    C: optC,
    D: optD,
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: bg,
        color: text,
        fontFamily: "system-ui, sans-serif",
        paddingBottom: 80,
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "16px 16px 8px",
          borderBottom: `1px solid ${border}`,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Target size={20} color="#f97316" />
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>
            MCQ Approximation Engine
          </div>
          <div style={{ fontSize: 11, color: muted }}>
            Eliminate options — never compute exactly
          </div>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 8,
            alignItems: "center",
          }}
        >
          {providerInfo && apiKey && (
            <span
              style={{
                fontSize: 10,
                background: "#1a3a1a",
                color: "#4ade80",
                border: "1px solid #22c55e33",
                borderRadius: 4,
                padding: "2px 6px",
              }}
            >
              {providerInfo.modelLabel}
            </span>
          )}
          <button
            type="button"
            data-ocid="approx.key.button"
            onClick={() => setShowKeyInput(!showKeyInput)}
            style={{
              background: "none",
              border: `1px solid ${border}`,
              borderRadius: 6,
              padding: "4px 8px",
              color: muted,
              cursor: "pointer",
              fontSize: 12,
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Key size={12} /> Key
          </button>
          {hasFirstResponse && (
            <button
              type="button"
              data-ocid="approx.reset.button"
              onClick={reset}
              style={{
                background: "none",
                border: `1px solid ${border}`,
                borderRadius: 6,
                padding: "4px 8px",
                color: muted,
                cursor: "pointer",
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <RotateCcw size={12} /> New
            </button>
          )}
        </div>
      </div>

      {/* Key input panel */}
      {showKeyInput && (
        <div
          style={{
            margin: "12px 16px",
            padding: 12,
            background: cardBg,
            border: `1px solid ${border}`,
            borderRadius: 8,
          }}
        >
          <div style={{ fontSize: 12, color: muted, marginBottom: 8 }}>
            Paste your Gemini / Groq / OpenAI API key
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              data-ocid="approx.key.input"
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIza... or gsk_..."
              style={{
                flex: 1,
                background: inputBg,
                border: `1px solid ${border}`,
                borderRadius: 6,
                padding: "6px 10px",
                color: text,
                fontSize: 13,
              }}
            />
            <button
              type="button"
              data-ocid="approx.key.save_button"
              onClick={saveKey}
              style={{
                background: "#f97316",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                padding: "6px 14px",
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* No key state */}
      {!apiKey && !showKeyInput && (
        <div
          style={{
            margin: "40px 16px",
            padding: 24,
            background: cardBg,
            border: `1px solid ${border}`,
            borderRadius: 10,
            textAlign: "center",
          }}
          data-ocid="approx.key.panel"
        >
          <Key size={32} color={muted} style={{ margin: "0 auto 12px" }} />
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            API Key Required
          </div>
          <div style={{ fontSize: 13, color: muted, marginBottom: 16 }}>
            Add a free Gemini or Groq key to start training
          </div>
          <button
            type="button"
            data-ocid="approx.key.open_modal_button"
            onClick={() => setShowKeyInput(true)}
            style={{
              background: "#f97316",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              padding: "8px 20px",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            Set API Key
          </button>
        </div>
      )}

      {apiKey && (
        <div style={{ padding: "12px 16px" }}>
          {/* Examples */}
          {!hasFirstResponse && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, color: muted, marginBottom: 6 }}>
                Try an example:
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {EXAMPLES.map((ex, i) => (
                  <button
                    type="button"
                    key={ex.q}
                    data-ocid={`approx.example.button.${i + 1}`}
                    onClick={() => loadExample(ex)}
                    style={{
                      background: inputBg,
                      border: `1px solid ${border}`,
                      borderRadius: 6,
                      padding: "4px 10px",
                      color: muted,
                      cursor: "pointer",
                      fontSize: 11,
                      fontFamily: "monospace",
                    }}
                  >
                    {ex.q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input area */}
          {!hasFirstResponse && (
            <div
              style={{
                background: cardBg,
                border: `1px solid ${border}`,
                borderRadius: 10,
                padding: 14,
                marginBottom: 12,
              }}
            >
              <textarea
                data-ocid="approx.question.textarea"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Paste question or expression here...\ne.g. sin²(37°) + cos²(37°)"
                rows={3}
                style={{
                  width: "100%",
                  background: inputBg,
                  border: `1px solid ${border}`,
                  borderRadius: 6,
                  padding: "8px 10px",
                  color: text,
                  fontSize: 14,
                  resize: "vertical",
                  fontFamily: "monospace",
                  boxSizing: "border-box",
                }}
              />

              {/* MCQ Options */}
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: muted, marginBottom: 6 }}>
                  MCQ Options (optional — leave blank for pure training)
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 6,
                  }}
                >
                  {(["A", "B", "C", "D"] as const).map((letter) => {
                    const val = { A: optA, B: optB, C: optC, D: optD }[letter];
                    const setter = {
                      A: setOptA,
                      B: setOptB,
                      C: setOptC,
                      D: setOptD,
                    }[letter];
                    return (
                      <div
                        key={letter}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <span
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 4,
                            background: "#f9731622",
                            border: "1px solid #f9731644",
                            color: "#f97316",
                            fontSize: 11,
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          {letter}
                        </span>
                        <input
                          data-ocid={`approx.option_${letter.toLowerCase()}.input`}
                          value={val}
                          onChange={(e) => setter(e.target.value)}
                          placeholder={`Option ${letter}`}
                          style={{
                            flex: 1,
                            background: inputBg,
                            border: `1px solid ${border}`,
                            borderRadius: 6,
                            padding: "5px 8px",
                            color: text,
                            fontSize: 13,
                            fontFamily: "monospace",
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                data-ocid="approx.find.primary_button"
                onClick={handleFind}
                disabled={!question.trim() || loading}
                style={{
                  marginTop: 12,
                  width: "100%",
                  background: !question.trim() ? "#333" : "#f97316",
                  color: !question.trim() ? muted : "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "10px",
                  cursor: !question.trim() ? "not-allowed" : "pointer",
                  fontWeight: 700,
                  fontSize: 15,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  transition: "background 0.15s",
                }}
              >
                {loading ? (
                  <>
                    <Loader2
                      size={16}
                      style={{ animation: "spin 1s linear infinite" }}
                    />
                    Analysing...
                  </>
                ) : (
                  <>
                    <Target size={16} /> Find Shortcut
                  </>
                )}
              </button>
            </div>
          )}

          {/* Loading state */}
          {loading && messages.length <= 1 && (
            <div
              data-ocid="approx.loading_state"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "14px 16px",
                background: cardBg,
                border: `1px solid ${border}`,
                borderRadius: 10,
                marginBottom: 12,
              }}
            >
              <Loader2
                size={16}
                style={{
                  animation: "spin 1s linear infinite",
                  color: "#f97316",
                }}
              />
              <span style={{ fontSize: 13, color: muted }}>
                Reading options and finding elimination path...
              </span>
            </div>
          )}

          {/* Error state */}
          {error && (
            <div
              data-ocid="approx.error_state"
              style={{
                padding: "10px 14px",
                background: "#2a1010",
                border: "1px solid #7f1d1d",
                borderRadius: 8,
                color: "#fca5a5",
                fontSize: 13,
                marginBottom: 12,
              }}
            >
              {error}
            </div>
          )}

          {/* First structured response */}
          {firstResponse && (
            <div
              data-ocid="approx.result.card"
              style={{
                background: cardBg,
                border: `1px solid ${border}`,
                borderRadius: 10,
                padding: 16,
                marginBottom: 12,
              }}
            >
              {/* Question recap */}
              <div
                style={{
                  fontSize: 13,
                  color: muted,
                  fontFamily: "monospace",
                  marginBottom: 12,
                  padding: "8px 10px",
                  background: inputBg,
                  borderRadius: 6,
                  borderLeft: "3px solid #f97316",
                }}
              >
                {question}
              </div>

              {/* Strategy badge */}
              <div style={{ marginBottom: 12 }}>
                <span
                  style={{
                    display: "inline-block",
                    background: `${STRATEGY_COLORS[firstResponse.strategy] ?? "#6b7280"}22`,
                    color: STRATEGY_COLORS[firstResponse.strategy] ?? "#6b7280",
                    border: `1px solid ${`${STRATEGY_COLORS[firstResponse.strategy] ?? "#6b7280"}44`}`,
                    borderRadius: 6,
                    padding: "3px 10px",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: 0.5,
                    textTransform: "uppercase",
                  }}
                >
                  {firstResponse.strategy}
                </span>
                <span
                  style={{
                    marginLeft: 8,
                    fontSize: 11,
                    color: "#4ade80",
                    fontWeight: 600,
                  }}
                >
                  ⏱ {firstResponse.timeSaved}
                </span>
              </div>

              {/* Elimination steps */}
              <div style={{ marginBottom: 14 }}>
                {firstResponse.steps.map((step, stepIdx) => (
                  <div
                    key={step.slice(0, 30)}
                    style={{
                      display: "flex",
                      gap: 10,
                      marginBottom: 8,
                      alignItems: "flex-start",
                    }}
                  >
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        background: "#f9731622",
                        color: "#f97316",
                        fontSize: 10,
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        marginTop: 1,
                      }}
                    >
                      {stepIdx + 1}
                    </span>
                    <span
                      style={{
                        fontSize: 13,
                        lineHeight: 1.5,
                        fontFamily: "monospace",
                      }}
                    >
                      {step}
                    </span>
                  </div>
                ))}
              </div>

              {/* Options result */}
              {(optA || optB || optC || optD) && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, color: muted, marginBottom: 6 }}>
                    OPTIONS
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 6,
                    }}
                  >
                    {(["A", "B", "C", "D"] as const).map((letter) => {
                      const optVal = optionsMap[letter];
                      if (!optVal) return null;
                      const isSurviving = firstResponse.surviving === letter;
                      const isEliminated =
                        firstResponse.surviving !== null && !isSurviving;
                      return (
                        <div
                          key={letter}
                          data-ocid={`approx.option_${letter.toLowerCase()}.card`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "7px 10px",
                            borderRadius: 7,
                            border: isSurviving
                              ? "1.5px solid #22c55e"
                              : `1px solid ${border}`,
                            background: isSurviving
                              ? "#14532d33"
                              : isEliminated
                                ? "#1a1a1a"
                                : inputBg,
                          }}
                        >
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 4,
                              background: isSurviving
                                ? "#22c55e22"
                                : "#f9731622",
                              border: `1px solid ${isSurviving ? "#22c55e44" : "#f9731644"}`,
                              color: isSurviving ? "#4ade80" : "#f97316",
                              fontSize: 11,
                              fontWeight: 700,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {letter}
                          </span>
                          <span
                            style={{
                              fontSize: 13,
                              fontFamily: "monospace",
                              color: isSurviving
                                ? "#4ade80"
                                : isEliminated
                                  ? muted
                                  : text,
                              textDecoration: isEliminated
                                ? "line-through"
                                : "none",
                              fontWeight: isSurviving ? 700 : 400,
                            }}
                          >
                            {optVal}
                          </span>
                          {isSurviving && (
                            <span style={{ marginLeft: "auto", fontSize: 14 }}>
                              ✓
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Exam tip */}
              <div
                style={{
                  fontSize: 12,
                  color: muted,
                  fontStyle: "italic",
                  padding: "8px 10px",
                  background: inputBg,
                  borderRadius: 6,
                  marginBottom: 10,
                  borderLeft: "3px solid #3b82f6",
                }}
              >
                💡 {firstResponse.examTip}
              </div>

              {/* Follow-up hint */}
              {firstResponse.followUpHint && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#f97316",
                    padding: "6px 10px",
                    background: "#f9731611",
                    borderRadius: 6,
                  }}
                >
                  💬 Try asking: <em>{firstResponse.followUpHint}</em>
                </div>
              )}
            </div>
          )}

          {/* Follow-up chat messages */}
          {followUpMessages.map((msg, i) => (
            <div
              key={`chat-${msg.role}-${String(typeof msg.content === "string" ? msg.content : "").slice(0, 10)}-${i}`}
              data-ocid={`approx.chat.item.${i + 1}`}
              style={{
                marginBottom: 8,
                display: "flex",
                justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  maxWidth: "88%",
                  padding: "8px 12px",
                  borderRadius:
                    msg.role === "user"
                      ? "12px 12px 4px 12px"
                      : "12px 12px 12px 4px",
                  background: msg.role === "user" ? "#f97316" : cardBg,
                  border: msg.role === "user" ? "none" : `1px solid ${border}`,
                  color: msg.role === "user" ? "#fff" : text,
                  fontSize: 13,
                  lineHeight: 1.5,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                }}
              >
                {typeof msg.content === "string"
                  ? msg.content
                  : JSON.stringify(msg.content)}
              </div>
            </div>
          ))}

          {/* Follow-up loading */}
          {loading && messages.length > 1 && (
            <div
              data-ocid="approx.followup.loading_state"
              style={{
                display: "flex",
                gap: 4,
                padding: "8px 4px",
                marginBottom: 8,
              }}
            >
              {[0, 1, 2].map((d) => (
                <div
                  key={d}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#f97316",
                    animation: `pulse 1s ease-in-out ${d * 0.2}s infinite`,
                  }}
                />
              ))}
            </div>
          )}

          <div ref={chatEndRef} />

          {/* Follow-up input */}
          {hasFirstResponse && (
            <div
              style={{
                position: "fixed",
                bottom: 0,
                left: 0,
                right: 0,
                padding: "10px 16px",
                background: isDark ? "#111" : "#f5f5f5",
                borderTop: `1px solid ${border}`,
                display: "flex",
                gap: 8,
              }}
            >
              <input
                data-ocid="approx.followup.input"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a follow-up... (Enter to send)"
                style={{
                  flex: 1,
                  background: inputBg,
                  border: `1px solid ${border}`,
                  borderRadius: 8,
                  padding: "8px 12px",
                  color: text,
                  fontSize: 13,
                }}
              />
              <button
                type="button"
                data-ocid="approx.followup.submit_button"
                onClick={handleFollowUp}
                disabled={!followUp.trim() || loading}
                style={{
                  background: !followUp.trim() ? "#333" : "#f97316",
                  color: !followUp.trim() ? muted : "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "8px 14px",
                  cursor: !followUp.trim() ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {loading ? (
                  <Loader2
                    size={14}
                    style={{ animation: "spin 1s linear infinite" }}
                  />
                ) : (
                  <Send size={14} />
                )}
              </button>
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
      `}</style>
    </div>
  );
}
