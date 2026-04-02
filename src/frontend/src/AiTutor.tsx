import {
  AlertTriangle,
  BrainCircuit,
  Camera,
  CheckCircle2,
  Loader2,
  MinusCircle,
  Share2,
} from "lucide-react";
import type React from "react";
import { useRef, useState } from "react";

interface AiTutorProps {
  theme: "dark" | "light";
}

interface VerifyBlock {
  calc_expr?: string;
  final_answer?: string;
  subject?: string;
}

interface ProviderInfo {
  provider: string;
  model: string;
  modelLabel: string;
  supportsImages: boolean;
}

function detectProvider(key: string): ProviderInfo {
  if (key.startsWith("AIza"))
    return {
      provider: "Gemini",
      model: "gemini-2.0-flash",
      modelLabel: "Gemini 2.0 Flash",
      supportsImages: true,
    };
  if (key.startsWith("gsk_"))
    return {
      provider: "Groq",
      model: "llama-3.3-70b-versatile",
      modelLabel: "Groq Llama 3.3 70B",
      supportsImages: false,
    };
  if (key.startsWith("sk-ant-"))
    return {
      provider: "Anthropic",
      model: "claude-3-haiku-20240307",
      modelLabel: "Anthropic Claude 3 Haiku",
      supportsImages: false,
    };
  if (key.startsWith("sk-"))
    return {
      provider: "OpenAI",
      model: "gpt-4o-mini",
      modelLabel: "OpenAI GPT-4o Mini",
      supportsImages: false,
    };
  return {
    provider: "Unknown",
    model: "",
    modelLabel: "",
    supportsImages: false,
  };
}

const SYSTEM_AVERAGE = `You are an AI math and science tutor for Indian students (Class 8-12, JEE, NEET, GATE).
You ONLY answer mathematics and science questions. If a question is not about math or science, politely decline in the same language.
Always respond in the SAME LANGUAGE as the question (Hindi, English, Hinglish, etc.).

For every answer, structure it as:
1. **Understanding**: Brief restatement of the problem
2. **Step-by-Step Solution**: Detailed steps
3. **Shortcut Method**: Faster approach or trick for exams
4. **Exam Tip**: One key tip relevant to JEE/NEET/GATE

At the very END of your response, after all content, append this exact block (no spaces, no newline before it):
CALC_VERIFY:{"calc_expr":"<expression that equals the final numerical answer, using only +,-,*,/,^,(),Math functions>","final_answer":"<numerical answer as a plain number>","subject":"<math|physics|chemistry>"}`;

const SYSTEM_TOPPER = `You are a concise AI tutor for advanced Indian students (JEE/NEET/GATE toppers).
You ONLY answer mathematics and science questions. Decline off-topic questions.
Respond in the SAME LANGUAGE as the question.
Be direct: formula → substitution → answer. No padding. Include one shortcut trick.

At the very END of your response, append:
CALC_VERIFY:{"calc_expr":"<expression>","final_answer":"<number>","subject":"<subject>"}`;

function extractVerifyBlock(text: string): {
  clean: string;
  block: VerifyBlock | null;
} {
  const match = text.match(/CALC_VERIFY:(\{[^\n]+\})/);
  if (!match) return { clean: text.trim(), block: null };
  try {
    const block = JSON.parse(match[1]) as VerifyBlock;
    const clean = text.replace(/CALC_VERIFY:\{[^\n]+\}/, "").trim();
    return { clean, block };
  } catch {
    const clean = text.replace(/CALC_VERIFY:[^\n]+/, "").trim();
    return { clean, block: null };
  }
}

function evaluateExpr(expr: string): number | null {
  try {
    const safe = expr
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/\^/g, "**");
    // eslint-disable-next-line no-new-func
    const result = new Function(`"use strict"; return (${safe})`)() as number;
    if (typeof result === "number" && Number.isFinite(result)) return result;
    return null;
  } catch {
    return null;
  }
}

function CalcProof({ block }: { block: VerifyBlock | null }) {
  const borderColor = "#333";
  const bgColor = "rgba(255,255,255,0.04)";

  if (!block || !block.calc_expr || !block.final_answer) {
    return (
      <div
        data-ocid="ai.proof.panel"
        style={{
          border: `1px solid ${borderColor}`,
          borderRadius: 12,
          padding: "12px 16px",
          background: bgColor,
          marginTop: 12,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <MinusCircle size={18} color="#888" />
        <span style={{ fontSize: 13, color: "#888" }}>— Not verifiable</span>
      </div>
    );
  }

  const computed = evaluateExpr(block.calc_expr);
  const expected = Number.parseFloat(block.final_answer);
  let status: "verified" | "mismatch" | "unverifiable" = "unverifiable";
  if (computed !== null && !Number.isNaN(expected)) {
    const tolerance = Math.abs(expected) * 0.0001 + 1e-9;
    status =
      Math.abs(computed - expected) <= tolerance ? "verified" : "mismatch";
  }

  const badgeConfig = {
    verified: {
      icon: <CheckCircle2 size={15} />,
      label: "✓ Verified",
      color: "#22c55e",
      bg: "rgba(34,197,94,0.12)",
    },
    mismatch: {
      icon: <AlertTriangle size={15} />,
      label: "⚠ Mismatch",
      color: "#f97316",
      bg: "rgba(249,115,22,0.12)",
    },
    unverifiable: {
      icon: <MinusCircle size={15} />,
      label: "— Not verifiable",
      color: "#888",
      bg: "rgba(128,128,128,0.1)",
    },
  }[status];

  return (
    <div
      data-ocid="ai.proof.panel"
      style={{
        border: `1.5px solid ${status === "verified" ? "rgba(34,197,94,0.3)" : status === "mismatch" ? "rgba(249,115,22,0.3)" : borderColor}`,
        borderRadius: 12,
        padding: "14px 16px",
        background: bgColor,
        marginTop: 14,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <BrainCircuit size={15} color="#888" />
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "#888",
            textTransform: "uppercase",
            letterSpacing: 1.2,
          }}
        >
          Calculator Proof
        </span>
      </div>
      <div style={{ fontSize: 13, color: "#ccc", marginBottom: 6 }}>
        <span style={{ color: "#888", marginRight: 6 }}>Expr:</span>
        <code
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
            background: "rgba(255,255,255,0.06)",
            padding: "2px 6px",
            borderRadius: 4,
          }}
        >
          {block.calc_expr}
        </code>
      </div>
      {computed !== null && (
        <div style={{ fontSize: 13, color: "#ccc", marginBottom: 10 }}>
          <span style={{ color: "#888", marginRight: 6 }}>Result:</span>
          <span
            style={{
              fontWeight: 700,
              fontFamily: "'JetBrains Mono', monospace",
            }}
          >
            {computed}
          </span>
        </div>
      )}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "5px 12px",
          borderRadius: 99,
          background: badgeConfig.bg,
          color: badgeConfig.color,
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {badgeConfig.icon}
        {badgeConfig.label}
      </div>
    </div>
  );
}

export function AiTutor({ theme }: AiTutorProps) {
  const isDark = theme === "dark";

  // Stored state
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("ultimath_api_key") || "",
  );
  const [savedKey, setSavedKey] = useState(
    () => localStorage.getItem("ultimath_api_key") || "",
  );
  const [studentMode, setStudentMode] = useState<"average" | "topper">(
    () =>
      (localStorage.getItem("ultimath_mode") as "average" | "topper") ||
      "average",
  );

  // UI state
  const [question, setQuestion] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState("");
  const [verifyBlock, setVerifyBlock] = useState<VerifyBlock | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const liveProviderInfo = detectProvider(apiKey);
  const fg = isDark ? "#fff" : "#111";
  const subFg = isDark ? "#aaa" : "#555";
  const border = isDark ? "#333" : "#ddd";
  const inputBg = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)";
  const sectionBg = isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)";

  function handleSaveKey() {
    localStorage.setItem("ultimath_api_key", apiKey);
    setSavedKey(apiKey);
  }

  function handleModeChange(mode: "average" | "topper") {
    setStudentMode(mode);
    localStorage.setItem("ultimath_mode", mode);
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const url = URL.createObjectURL(file);
    setImagePreview(url);
  }

  async function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(",")[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function handleAsk() {
    if (!savedKey) {
      setError("Please enter and save your API key first.");
      return;
    }
    if (!question.trim() && !imageFile) {
      setError("Please enter a question or attach an image.");
      return;
    }

    const detectedProvider = detectProvider(savedKey);

    if (imageFile && !detectedProvider.supportsImages) {
      setError(
        `Photo input requires a Gemini key. ${detectedProvider.modelLabel} does not support image input.`,
      );
      return;
    }

    setLoading(true);
    setError("");
    setAnswer("");
    setVerifyBlock(null);

    const systemPrompt =
      studentMode === "topper" ? SYSTEM_TOPPER : SYSTEM_AVERAGE;

    try {
      let responseText = "";
      const key = savedKey;

      if (detectedProvider.provider === "Gemini") {
        const parts: object[] = [];
        if (imageFile) {
          const b64 = await fileToBase64(imageFile);
          parts.push({ inline_data: { mime_type: "image/jpeg", data: b64 } });
        }
        parts.push({
          text: `${systemPrompt}\n\n${question}`,
        });
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts }] }),
          },
        );
        const data = await res.json();
        if (!res.ok)
          throw new Error(data?.error?.message || "Gemini API error");
        responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      } else if (detectedProvider.provider === "OpenAI") {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: detectedProvider.model,
            messages: [
              {
                role: "user",
                content: `${systemPrompt}\n\n${question}`,
              },
            ],
          }),
        });
        const data = await res.json();
        if (!res.ok)
          throw new Error(data?.error?.message || "OpenAI API error");
        responseText = data.choices?.[0]?.message?.content || "";
      } else if (detectedProvider.provider === "Anthropic") {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: detectedProvider.model,
            max_tokens: 1024,
            messages: [
              {
                role: "user",
                content: `${systemPrompt}\n\n${question}`,
              },
            ],
          }),
        });
        const data = await res.json();
        if (!res.ok)
          throw new Error(data?.error?.message || "Anthropic API error");
        responseText = data.content?.[0]?.text || "";
      } else if (detectedProvider.provider === "Groq") {
        const res = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify({
              model: detectedProvider.model,
              messages: [
                {
                  role: "user",
                  content: `${systemPrompt}\n\n${question}`,
                },
              ],
            }),
          },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || "Groq API error");
        responseText = data.choices?.[0]?.message?.content || "";
      } else {
        throw new Error("Unknown API provider. Please check your key format.");
      }

      const { clean, block } = extractVerifyBlock(responseText);
      setAnswer(clean);
      setVerifyBlock(block);
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : "An error occurred. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleShare() {
    const text = `Question: ${question}\n\nAnswer: ${answer}`;
    if (navigator.share) {
      await navigator.share({ title: "Ultimath AI Answer", text });
    } else {
      await navigator.clipboard.writeText(text);
    }
  }

  return (
    <main
      data-ocid="ai.panel"
      style={{
        flex: 1,
        overflowY: "auto",
        padding: "20px 16px",
        color: fg,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        maxWidth: 640,
        margin: "0 auto",
        width: "100%",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 4,
        }}
      >
        <BrainCircuit size={22} color="var(--calc-accent, #ff9500)" />
        <span
          style={{
            fontSize: 18,
            fontWeight: 700,
            fontFamily: "'Rajdhani', sans-serif",
            letterSpacing: 1,
          }}
        >
          AI Tutor
        </span>
      </div>

      {/* API Key Section */}
      <section
        style={{
          background: sectionBg,
          border: `1px solid ${border}`,
          borderRadius: 12,
          padding: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: subFg,
            textTransform: "uppercase",
            letterSpacing: 1.2,
            display: "block",
            marginBottom: 8,
          }}
        >
          AI API Key
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            data-ocid="ai.key.input"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste your Gemini, Groq, OpenAI or Anthropic key"
            style={{
              flex: 1,
              background: inputBg,
              border: `1px solid ${border}`,
              borderRadius: 8,
              padding: "9px 12px",
              color: fg,
              fontSize: 13,
              outline: "none",
              fontFamily: "'JetBrains Mono', monospace",
            }}
          />
          <button
            data-ocid="ai.key.save_button"
            type="button"
            onClick={handleSaveKey}
            style={{
              background: "var(--calc-accent, #ff9500)",
              color: "#000",
              border: "none",
              borderRadius: 8,
              padding: "9px 16px",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 0.5,
            }}
          >
            Save
          </button>
        </div>
        {apiKey && (
          <div
            style={{
              marginTop: 8,
              fontSize: 12,
              color:
                liveProviderInfo.provider === "Unknown" ? "#f97316" : "#22c55e",
            }}
          >
            {liveProviderInfo.provider === "Unknown"
              ? "⚠ Unknown key format"
              : `✓ ${liveProviderInfo.modelLabel}${!liveProviderInfo.supportsImages ? " (text only)" : ""}`}
          </div>
        )}
      </section>

      {/* Student Mode */}
      <section
        style={{
          background: sectionBg,
          border: `1px solid ${border}`,
          borderRadius: 12,
          padding: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: subFg,
            textTransform: "uppercase",
            letterSpacing: 1.2,
            display: "block",
            marginBottom: 10,
          }}
        >
          Student Mode
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {(["average", "topper"] as const).map((mode) => (
            <button
              key={mode}
              data-ocid={`ai.mode.${mode}.toggle`}
              type="button"
              onClick={() => handleModeChange(mode)}
              style={{
                flex: 1,
                padding: "10px 0",
                borderRadius: 8,
                border: `1.5px solid ${studentMode === mode ? "var(--calc-accent, #ff9500)" : border}`,
                background:
                  studentMode === mode ? "rgba(255,149,0,0.12)" : inputBg,
                color:
                  studentMode === mode ? "var(--calc-accent, #ff9500)" : subFg,
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
                fontFamily: "'Rajdhani', sans-serif",
                letterSpacing: 0.5,
                textTransform: "capitalize",
              }}
            >
              {mode === "average" ? "📘 Average" : "🏆 Topper"}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 8, fontSize: 11, color: subFg }}>
          {studentMode === "average"
            ? "Detailed step-by-step explanations with exam tips"
            : "Concise formula→answer style for advanced students"}
        </div>
      </section>

      {/* Question + Photo */}
      <section
        style={{
          background: sectionBg,
          border: `1px solid ${border}`,
          borderRadius: 12,
          padding: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: subFg,
            textTransform: "uppercase",
            letterSpacing: 1.2,
            display: "block",
            marginBottom: 8,
          }}
        >
          Your Question
        </div>
        <textarea
          data-ocid="ai.question.textarea"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={4}
          placeholder="Type your math/science question here... (JEE, NEET, GATE, Class 8-12)"
          style={{
            width: "100%",
            background: inputBg,
            border: `1px solid ${border}`,
            borderRadius: 8,
            padding: "10px 12px",
            color: fg,
            fontSize: 14,
            resize: "vertical",
            outline: "none",
            fontFamily: "inherit",
            minHeight: 90,
            boxSizing: "border-box",
          }}
        />

        {/* Photo input */}
        <div
          style={{
            marginTop: 10,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <button
            data-ocid="ai.photo.upload_button"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: inputBg,
              border: `1px solid ${border}`,
              borderRadius: 8,
              padding: "8px 14px",
              color: subFg,
              fontSize: 13,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <Camera size={15} />
            {imageFile ? "Change Photo" : "Attach Photo"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={handleImageSelect}
          />
          {imagePreview && (
            <img
              src={imagePreview}
              alt="preview"
              style={{
                maxHeight: 80,
                borderRadius: 6,
                border: `1px solid ${border}`,
              }}
            />
          )}
          {imageFile && (
            <button
              type="button"
              onClick={() => {
                setImageFile(null);
                setImagePreview(null);
              }}
              style={{
                background: "none",
                border: "none",
                color: "#f87171",
                cursor: "pointer",
                fontSize: 18,
                lineHeight: 1,
              }}
            >
              ×
            </button>
          )}
        </div>
      </section>

      {/* Ask button */}
      <button
        data-ocid="ai.ask.primary_button"
        type="button"
        disabled={loading}
        onClick={handleAsk}
        style={{
          width: "100%",
          padding: "14px 0",
          borderRadius: 12,
          border: "none",
          background: loading
            ? "rgba(255,149,0,0.4)"
            : "var(--calc-accent, #ff9500)",
          color: "#000",
          fontSize: 16,
          fontWeight: 800,
          cursor: loading ? "not-allowed" : "pointer",
          fontFamily: "'Rajdhani', sans-serif",
          letterSpacing: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {loading ? (
          <>
            <Loader2
              size={18}
              style={{ animation: "spin 1s linear infinite" }}
            />
            Thinking...
          </>
        ) : (
          "ASK AI TUTOR"
        )}
      </button>

      {/* Error */}
      {error && (
        <div
          data-ocid="ai.error_state"
          style={{
            color: "#f87171",
            fontSize: 13,
            padding: "10px 14px",
            background: "rgba(248,113,113,0.08)",
            border: "1px solid rgba(248,113,113,0.2)",
            borderRadius: 8,
          }}
        >
          {error}
        </div>
      )}

      {/* Answer */}
      {answer && (
        <section
          data-ocid="ai.answer.panel"
          style={{
            background: sectionBg,
            border: `1px solid ${border}`,
            borderRadius: 12,
            padding: 16,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: subFg,
              textTransform: "uppercase",
              letterSpacing: 1.2,
              marginBottom: 12,
            }}
          >
            Answer
          </div>
          <div
            style={{
              fontSize: 14,
              lineHeight: 1.75,
              color: fg,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {answer}
          </div>

          <CalcProof block={verifyBlock} />

          {/* Share */}
          <button
            data-ocid="ai.share.button"
            type="button"
            onClick={handleShare}
            style={{
              marginTop: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: inputBg,
              border: `1px solid ${border}`,
              borderRadius: 8,
              padding: "9px 16px",
              color: subFg,
              fontSize: 13,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            <Share2 size={14} />
            Share Answer
          </button>
        </section>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </main>
  );
}
