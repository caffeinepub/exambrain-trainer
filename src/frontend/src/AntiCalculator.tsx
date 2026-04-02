import { Key, Loader2, RotateCcw, Send, Zap } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";

interface AntiCalculatorProps {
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

interface TrainerResponse {
  badge:
    | "IDENTITY"
    | "CANCELLATION"
    | "CONSTANT_SUB"
    | "APPROXIMATION"
    | "FACTORING"
    | "FALLBACK";
  timeSaved: string;
  recognition: string;
  steps: string[];
  elimination?: string;
  examTip: string;
}

interface Message {
  role: "user" | "assistant";
  content: string | TrainerResponse;
  badge?: string;
  timeSaved?: string;
}

const BADGE_COLORS: Record<string, string> = {
  IDENTITY: "#3b82f6",
  CANCELLATION: "#22c55e",
  CONSTANT_SUB: "#a855f7",
  APPROXIMATION: "#f97316",
  FACTORING: "#14b8a6",
  FALLBACK: "#6b7280",
};

const BADGE_LABELS: Record<string, string> = {
  IDENTITY: "Identity",
  CANCELLATION: "Cancellation",
  CONSTANT_SUB: "Constant Sub",
  APPROXIMATION: "Approximation",
  FACTORING: "Factoring",
  FALLBACK: "Strategy Needed",
};

const EXAMPLES = [
  "6.626×10⁻³⁴ ÷ 3×10⁸",
  "sin(37°) × cos(53°)",
  "√9.8 × 3.14",
  "sin²θ + cos²θ, Options: A)0 B)1 C)2 D)π",
];

const SYSTEM_PROMPT = `You are an Anti-Calculator Trainer for JEE/NEET/GATE students in India.

ABSOLUTE RULE — NEVER GIVE THE FINAL NUMERICAL ANSWER:
You must NEVER compute or state the final numerical value that answers the question.
If you are about to write the answer number, STOP. Give an approximation range instead, or tell the student to use the shortcut to get there themselves.
This rule has NO exceptions. Not even "just this once." Not even for simple arithmetic.

YOUR JOB:
1. Classify the input into ONE of these strategies:
   - IDENTITY: Trig identity, algebraic identity, log rules — recognize pattern, no arithmetic needed
   - CANCELLATION: Powers of 10, common factors — cancel before multiplying/dividing
   - CONSTANT_SUB: Replace √9.8≈π, sin37°≈0.6, cos37°≈0.8, g≈10, √2≈1.41, √3≈1.73
   - APPROXIMATION: Round to nearest clean number, estimate order of magnitude
   - FACTORING: Rearrange multiplication to create round numbers

2. Generate the fastest manual shortcut path — max 4 numbered steps.

3. If MCQ options are provided, add an ELIMINATION section showing which options are ruled out and why — without computing the exact answer.

4. If no clean shortcut exists, respond with the FALLBACK format.

OUTPUT FORMAT — ALWAYS use this exact JSON structure (no markdown, raw JSON only):
{
  "badge": "IDENTITY" | "CANCELLATION" | "CONSTANT_SUB" | "APPROXIMATION" | "FACTORING" | "FALLBACK",
  "timeSaved": "⚡ 0 sec — recognize don't compute" | "⏱ ~15 sec" | "⏱ ~20 sec" | "⏱ ~30 sec" | "⏱ ~45 sec",
  "recognition": "One line: what pattern is hiding in this expression",
  "steps": ["Step 1...", "Step 2...", "Step 3...", "Step 4..."],
  "elimination": "Only if MCQ options given: which options are eliminated and why",
  "examTip": "One line: when to use this strategy in a real JEE/NEET paper"
}

FALLBACK format (when no clean shortcut exists):
{
  "badge": "FALLBACK",
  "timeSaved": "⏱ strategy needed",
  "recognition": "No direct shortcut for this expression",
  "steps": ["In JEE, expressions like this without standard values always test an identity or have widely-spaced options", "Paste the MCQ options — I can show you how to eliminate without computing"],
  "examTip": "When stuck on a non-standard expression, elimination is faster than computation"
}

LANGUAGE: Respond in the same language as the student's input. If input is in Hindi/Hinglish, respond in Hindi/Hinglish.`;

function parseResponse(text: string): TrainerResponse {
  try {
    return JSON.parse(text) as TrainerResponse;
  } catch {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      try {
        return JSON.parse(match[1]) as TrainerResponse;
      } catch {
        // ignore
      }
    }
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]) as TrainerResponse;
      } catch {
        // ignore
      }
    }
    throw new Error("Could not parse AI response as JSON");
  }
}

async function callAI(
  key: string,
  provider: ProviderInfo,
  prevMessages: Message[],
  expression: string,
  mcqOptions: string,
): Promise<TrainerResponse> {
  const userContent = `${expression}${mcqOptions ? `\nMCQ Options: ${mcqOptions}` : ""}`;

  if (provider.provider === "Gemini") {
    const parts: { text: string }[] = [];
    parts.push({ text: `${SYSTEM_PROMPT}\n\n` });
    for (const msg of prevMessages) {
      if (msg.role === "user") {
        parts.push({
          text: `Student: ${typeof msg.content === "string" ? msg.content : ""}\n`,
        });
      } else {
        parts.push({
          text: `Trainer: ${typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content)}\n`,
        });
      }
    }
    parts.push({ text: `Student: ${userContent}` });

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] }),
      },
    );
    const data = await res.json();
    const responseText: string =
      data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return parseResponse(responseText);
  }

  const apiMessages: { role: string; content: string }[] = [
    { role: "system", content: SYSTEM_PROMPT },
  ];
  for (const msg of prevMessages) {
    apiMessages.push({
      role: msg.role === "user" ? "user" : "assistant",
      content:
        typeof msg.content === "string"
          ? msg.content
          : JSON.stringify(msg.content),
    });
  }
  apiMessages.push({ role: "user", content: userContent });

  let url = "https://api.openai.com/v1/chat/completions";
  const headers: Record<string, string | undefined> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`,
  };

  if (provider.provider === "Groq") {
    url = "https://api.groq.com/openai/v1/chat/completions";
  } else if (provider.provider === "Anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    headers.Authorization = undefined;
  }

  const cleanHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined) cleanHeaders[k] = v;
  }

  const res = await fetch(url, {
    method: "POST",
    headers: cleanHeaders,
    body: JSON.stringify({
      model: provider.model,
      messages: apiMessages,
      max_tokens: 1024,
    }),
  });
  const data = await res.json();
  const responseText: string =
    data.choices?.[0]?.message?.content ?? data.content?.[0]?.text ?? "";
  return parseResponse(responseText);
}

export function AntiCalculator({ theme }: AntiCalculatorProps) {
  const isDark = theme === "dark";
  const bg = isDark ? "#1a1a1a" : "#f5f5f5";
  const surface = isDark ? "#242424" : "#ffffff";
  const border = isDark ? "#333" : "#ddd";
  const textColor = isDark ? "#ffffff" : "#111111";
  const muted = isDark ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)";
  const accent = "#f97316";

  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("ultimath_api_key") || "",
  );
  const [expression, setExpression] = useState("");
  const [mcqOptions, setMcqOptions] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const provider = detectProvider(apiKey);
  const hasKey = apiKey.length > 0 && provider.provider !== "Unknown";

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on any message/loading change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleTrain = async () => {
    if (!expression.trim() || loading) return;
    setError("");
    const capturedExpr = expression.trim();
    const capturedMcq = mcqOptions.trim();
    const userMsg: Message = {
      role: "user",
      content: capturedExpr + (capturedMcq ? `\nOptions: ${capturedMcq}` : ""),
    };
    const prevMessages = [...messages];
    setMessages((prev) => [...prev, userMsg]);
    setExpression("");
    setMcqOptions("");
    setLoading(true);
    try {
      const result = await callAI(
        apiKey,
        provider,
        prevMessages,
        capturedExpr,
        capturedMcq,
      );
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: result,
          badge: result.badge,
          timeSaved: result.timeSaved,
        },
      ]);
    } catch (e: unknown) {
      setError(
        e instanceof Error
          ? e.message
          : "AI call failed. Check your API key and try again.",
      );
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleTrain();
    }
  };

  const handleNewProblem = () => {
    setMessages([]);
    setExpression("");
    setMcqOptions("");
    setError("");
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: bg,
        display: "flex",
        flexDirection: "column",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: textColor,
        zIndex: 100,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 16px",
          borderBottom: `1px solid ${border}`,
          flexShrink: 0,
          background: surface,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 22 }}>⚡</span>
          <span
            style={{
              fontFamily: "'Rajdhani', sans-serif",
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: 1,
              color: accent,
            }}
          >
            No-Calc Trainer
          </span>
        </div>
        <button
          type="button"
          data-ocid="trainer.key.button"
          onClick={() => setShowKeyInput((v) => !v)}
          style={{
            background: showKeyInput ? "rgba(249,115,22,0.15)" : "transparent",
            border: `1px solid ${showKeyInput ? accent : border}`,
            borderRadius: 8,
            padding: "6px 10px",
            color: showKeyInput ? accent : muted,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 4,
            fontSize: 13,
          }}
        >
          <Key size={14} />
          <span>API Key</span>
        </button>
      </div>

      {/* API Key Panel */}
      {showKeyInput && (
        <div
          style={{
            padding: "12px 16px",
            borderBottom: `1px solid ${border}`,
            background: isDark ? "#1e1e1e" : "#f9f9f9",
            flexShrink: 0,
          }}
        >
          <input
            type="password"
            data-ocid="trainer.key.input"
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              localStorage.setItem("ultimath_api_key", e.target.value);
            }}
            placeholder="Paste your API key..."
            style={{
              width: "100%",
              background: surface,
              border: `1px solid ${border}`,
              borderRadius: 8,
              padding: "10px 12px",
              color: textColor,
              fontSize: 14,
              outline: "none",
              boxSizing: "border-box",
            }}
          />
          {apiKey.length > 0 && (
            <div
              style={{
                marginTop: 6,
                fontSize: 12,
                color: provider.provider !== "Unknown" ? "#22c55e" : muted,
                fontWeight: 600,
              }}
            >
              {provider.provider !== "Unknown"
                ? provider.modelLabel
                : "Unknown key format"}
            </div>
          )}
        </div>
      )}

      {/* Messages Area */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {!hasKey && messages.length === 0 && (
          <div
            data-ocid="trainer.no_key.card"
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              textAlign: "center",
              color: muted,
              padding: 32,
            }}
          >
            <Key size={40} style={{ opacity: 0.4 }} />
            <div style={{ fontSize: 16, fontWeight: 600, color: textColor }}>
              Add your API key to start training
            </div>
            <div style={{ fontSize: 13, maxWidth: 260 }}>
              Tap the API Key button above and paste your Gemini or Groq key.
              Training is free with your own key.
            </div>
            <button
              type="button"
              onClick={() => setShowKeyInput(true)}
              style={{
                marginTop: 8,
                background: accent,
                border: "none",
                borderRadius: 10,
                padding: "10px 24px",
                color: "#fff",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
                fontFamily: "'Rajdhani', sans-serif",
                letterSpacing: 1,
              }}
            >
              Add Key
            </button>
          </div>
        )}

        {hasKey && messages.length === 0 && (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              color: muted,
              textAlign: "center",
              padding: 24,
            }}
          >
            <span style={{ fontSize: 40 }}>⚡</span>
            <div style={{ fontSize: 15, fontWeight: 600, color: textColor }}>
              Type any JEE/NEET expression
            </div>
            <div style={{ fontSize: 12, maxWidth: 280 }}>
              I will never give you the answer. I will teach you the fastest
              shortcut to get there yourself.
            </div>
            <div
              style={{
                marginTop: 16,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 12,
                color: muted,
                background: surface,
                borderRadius: 10,
                padding: "12px 16px",
                border: `1px solid ${border}`,
                width: "100%",
                maxWidth: 320,
                textAlign: "left",
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  marginBottom: 4,
                  color: textColor,
                  fontSize: 11,
                  letterSpacing: 1,
                }}
              >
                TRY THESE
              </div>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setExpression(ex)}
                  style={{
                    background: "transparent",
                    border: `1px solid ${border}`,
                    borderRadius: 6,
                    padding: "5px 10px",
                    color: accent,
                    fontSize: 12,
                    cursor: "pointer",
                    textAlign: "left",
                    fontFamily: "monospace",
                  }}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: message index is stable position
            key={`msg-${i}`}
            data-ocid={`trainer.item.${i + 1}`}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            {msg.role === "user" ? (
              <div
                style={{
                  background: isDark ? "#2d2d2d" : "#e8e8e8",
                  border: `1px solid ${border}`,
                  borderRadius: "16px 16px 4px 16px",
                  padding: "10px 14px",
                  maxWidth: "80%",
                  fontSize: 14,
                  color: textColor,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                }}
              >
                {typeof msg.content === "string" ? msg.content : ""}
              </div>
            ) : (
              <AssistantCard
                response={msg.content as TrainerResponse}
                isDark={isDark}
                surface={surface}
                border={border}
                textColor={textColor}
                muted={muted}
                accent={accent}
              />
            )}
          </div>
        ))}

        {loading && (
          <div
            data-ocid="trainer.loading_state"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: muted,
              fontSize: 13,
            }}
          >
            <Loader2
              size={16}
              style={{ animation: "spin 1s linear infinite" }}
            />
            <span>Analyzing shortcut path...</span>
          </div>
        )}

        {error && (
          <div
            data-ocid="trainer.error_state"
            style={{
              background: "rgba(239,68,68,0.1)",
              border: "1px solid rgba(239,68,68,0.3)",
              borderRadius: 10,
              padding: "10px 14px",
              fontSize: 13,
              color: "#ef4444",
            }}
          >
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div
        style={{
          borderTop: `1px solid ${border}`,
          background: surface,
          padding: "12px 16px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          flexShrink: 0,
          paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <textarea
          ref={textareaRef}
          data-ocid="trainer.input"
          value={expression}
          onChange={(e) => setExpression(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type expression or question... (e.g. sin(37°) × cos(53°))"
          rows={2}
          style={{
            width: "100%",
            background: isDark ? "#2a2a2a" : "#f0f0f0",
            border: `1px solid ${border}`,
            borderRadius: 10,
            padding: "10px 12px",
            color: textColor,
            fontSize: 14,
            resize: "none",
            outline: "none",
            boxSizing: "border-box",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
        />
        <input
          data-ocid="trainer.search_input"
          type="text"
          value={mcqOptions}
          onChange={(e) => setMcqOptions(e.target.value)}
          placeholder="MCQ options? e.g. A)1 B)2 C)10 D)100"
          style={{
            width: "100%",
            background: isDark ? "#2a2a2a" : "#f0f0f0",
            border: `1px solid ${border}`,
            borderRadius: 10,
            padding: "8px 12px",
            color: textColor,
            fontSize: 13,
            outline: "none",
            boxSizing: "border-box",
          }}
        />
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            data-ocid="trainer.secondary_button"
            onClick={handleNewProblem}
            style={{
              flex: 1,
              background: "transparent",
              border: `1px solid ${border}`,
              borderRadius: 10,
              padding: "10px",
              color: muted,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 0.5,
            }}
          >
            <RotateCcw size={14} />
            New Problem
          </button>
          <button
            type="button"
            data-ocid="trainer.primary_button"
            onClick={handleTrain}
            disabled={loading || !expression.trim() || !hasKey}
            style={{
              flex: 2,
              background:
                loading || !expression.trim() || !hasKey
                  ? "rgba(249,115,22,0.3)"
                  : accent,
              border: "none",
              borderRadius: 10,
              padding: "10px",
              color: "#fff",
              fontSize: 14,
              fontWeight: 700,
              cursor:
                loading || !expression.trim() || !hasKey
                  ? "not-allowed"
                  : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 1,
            }}
          >
            {loading ? (
              <Loader2
                size={16}
                style={{ animation: "spin 1s linear infinite" }}
              />
            ) : (
              <>
                <Zap size={16} />
                Train Me
                <Send size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      <style>
        {
          "@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }"
        }
      </style>
    </div>
  );
}

function AssistantCard({
  response,
  isDark,
  surface,
  border,
  textColor,
  muted,
  accent,
}: {
  response: TrainerResponse;
  isDark: boolean;
  surface: string;
  border: string;
  textColor: string;
  muted: string;
  accent: string;
}) {
  const badgeColor = BADGE_COLORS[response.badge] ?? "#6b7280";
  const badgeLabel = BADGE_LABELS[response.badge] ?? response.badge;
  const badgeBg = `${badgeColor}22`;
  const badgeBorder = `${badgeColor}55`;
  const stepBg = `${badgeColor}22`;

  return (
    <div
      style={{
        background: surface,
        border: `1px solid ${border}`,
        borderRadius: "4px 16px 16px 16px",
        padding: 0,
        maxWidth: "92%",
        overflow: "hidden",
      }}
    >
      {/* Badge row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px 6px",
          borderBottom: `1px solid ${isDark ? "#2a2a2a" : "#eee"}`,
        }}
      >
        <span
          style={{
            background: badgeBg,
            border: `1px solid ${badgeBorder}`,
            color: badgeColor,
            borderRadius: 6,
            padding: "2px 9px",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: 0.8,
            fontFamily: "'Rajdhani', sans-serif",
          }}
        >
          {badgeLabel}
        </span>
        <span style={{ fontSize: 11, color: muted, fontWeight: 600 }}>
          {response.timeSaved}
        </span>
      </div>

      {/* Recognition */}
      <div
        style={{
          padding: "10px 14px 6px",
          fontSize: 13,
          color: muted,
          fontStyle: "italic",
        }}
      >
        {response.recognition}
      </div>

      {/* Steps */}
      <div style={{ padding: "6px 14px" }}>
        {response.steps.map((step, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: step index is stable position
            key={`step-${i}`}
            style={{
              display: "flex",
              gap: 8,
              marginBottom: 6,
              fontSize: 13,
              color: textColor,
            }}
          >
            <span
              style={{
                background: stepBg,
                color: badgeColor,
                borderRadius: "50%",
                width: 20,
                height: 20,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 10,
                fontWeight: 700,
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              {i + 1}
            </span>
            <span style={{ lineHeight: 1.5 }}>{step}</span>
          </div>
        ))}
      </div>

      {/* Elimination */}
      {response.elimination && (
        <div
          style={{
            margin: "4px 14px",
            background: isDark ? "#1e2a1e" : "#f0fdf4",
            border: "1px solid rgba(34,197,94,0.2)",
            borderRadius: 8,
            padding: "8px 12px",
            fontSize: 12,
            color: "#22c55e",
          }}
        >
          <div
            style={{
              fontWeight: 700,
              marginBottom: 2,
              fontSize: 10,
              letterSpacing: 0.8,
            }}
          >
            ELIMINATION
          </div>
          {response.elimination}
        </div>
      )}

      {/* Exam Tip */}
      <div
        style={{
          padding: "8px 14px 12px",
          fontSize: 11,
          color: accent,
          fontWeight: 500,
          display: "flex",
          alignItems: "flex-start",
          gap: 5,
        }}
      >
        <span style={{ marginTop: 1 }}>💡</span>
        <span>{response.examTip}</span>
      </div>
    </div>
  );
}
