import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Search,
  XCircle,
} from "lucide-react";
import type React from "react";
import { useRef, useState } from "react";

interface RoughWorkAuditorProps {
  theme: "dark" | "light";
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

interface StepVerdict {
  step_num: number;
  status: "correct" | "wrong" | "skip";
  note: string;
  expression?: string;
  student_value?: string;
  correct_value?: string;
  calc_verified_value?: string;
}

interface AuditResult {
  overall_verdict: string;
  concept_correct: boolean;
  steps: StepVerdict[];
  one_fix: string;
}

const AUDIT_SYSTEM = `You are a JEE/NEET rough work auditor. Your job is NOT to teach or explain. Your job is to find execution errors in a student's work.

AUDIT PROCESS (follow exactly):
1. SILENT FULL READ: Read the entire work without judgment. Understand the problem, method, and final answer.
2. REFERENCE PATH: Internally generate the correct solution path for this problem.
3. COMPARE: Compare each step of the student's work against your reference path.
4. HOLISTIC JUDGMENT: Key rules:
   - If a step has an error but a later step self-corrects mark the wrong step but note self-corrected downstream
   - If step 1 uses wrong formula and all later steps follow it consistently the root error is step 1, flag others as cascading from step 1 error
   - Distinguish: ARITHMETIC SLIP (right method, wrong number) vs CONCEPT ERROR (wrong formula/approach)
   - If overall direction is correct but one number is wrong the verdict is favorable

OUTPUT: Return ONLY this JSON, nothing else:
{"overall_verdict":"<1 sentence>","concept_correct":<true/false>,"steps":[{"step_num":<n>,"status":"correct"|"wrong"|"skip","note":"<brief>","expression":"<math expr if numerical calc in this step, else omit>","student_value":"<what student wrote, if numerical>","correct_value":"<correct number>"}],"one_fix":"<single most impactful fix>"}`;

function evalExpr(expr: string): number | null {
  try {
    const safe = expr
      .replace(/\u00d7/g, "*")
      .replace(/\u00f7/g, "/")
      .replace(/\^/g, "**");
    // eslint-disable-next-line no-new-func
    const r = new Function(`"use strict"; return (${safe})`)() as number;
    if (typeof r === "number" && Number.isFinite(r)) return r;
    return null;
  } catch {
    return null;
  }
}

export function RoughWorkAuditor({ theme }: RoughWorkAuditorProps) {
  const isDark = theme === "dark";
  const fg = isDark ? "#fff" : "#111";
  const subFg = isDark ? "#aaa" : "#555";
  const border = isDark ? "#333" : "#ddd";
  const inputBg = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)";
  const sectionBg = isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)";

  const savedKey = localStorage.getItem("ultimath_api_key") || "";
  const [inputMode, setInputMode] = useState<"photo" | "text">("text");
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>("image/jpeg");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [textInput, setTextInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const providerInfo = detectProvider(savedKey);

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoPreview(URL.createObjectURL(file));
    setPhotoMime(file.type || "image/jpeg");
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoData((reader.result as string).split(",")[1]);
    };
    reader.readAsDataURL(file);
  }

  function handleClearPhoto() {
    setPhotoData(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleReset() {
    setAuditResult(null);
    setError(null);
    setPhotoData(null);
    setPhotoPreview(null);
    setTextInput("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleAudit() {
    if (!savedKey) {
      setError("No API key. Go to AI Tutor tab to add your key.");
      return;
    }
    if (inputMode === "photo" && !photoData) {
      setError("Please select a photo of your rough work.");
      return;
    }
    if (inputMode === "text" && !textInput.trim()) {
      setError("Please enter your rough work.");
      return;
    }
    if (inputMode === "photo" && !providerInfo.supportsImages) {
      setError(
        "Photo audit requires a Gemini key. Switch to text input or add a Gemini key in AI Tutor tab.",
      );
      return;
    }
    setIsLoading(true);
    setError(null);
    setAuditResult(null);
    try {
      let responseText = "";
      const key = savedKey;
      if (providerInfo.provider === "Gemini") {
        const parts: object[] = [];
        if (inputMode === "photo" && photoData) {
          parts.push({
            inline_data: { mime_type: photoMime, data: photoData },
          });
          parts.push({
            text: `${AUDIT_SYSTEM}\n\nPlease audit this rough work.`,
          });
        } else {
          parts.push({
            text: `${AUDIT_SYSTEM}\n\nPlease audit this rough work:\n\n${textInput}`,
          });
        }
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
      } else if (providerInfo.provider === "OpenAI") {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: providerInfo.model,
            messages: [
              {
                role: "user",
                content: `${AUDIT_SYSTEM}\n\nPlease audit this rough work:\n\n${textInput}`,
              },
            ],
          }),
        });
        const data = await res.json();
        if (!res.ok)
          throw new Error(data?.error?.message || "OpenAI API error");
        responseText = data.choices?.[0]?.message?.content || "";
      } else if (providerInfo.provider === "Anthropic") {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: providerInfo.model,
            max_tokens: 1024,
            messages: [
              {
                role: "user",
                content: `${AUDIT_SYSTEM}\n\nPlease audit this rough work:\n\n${textInput}`,
              },
            ],
          }),
        });
        const data = await res.json();
        if (!res.ok)
          throw new Error(data?.error?.message || "Anthropic API error");
        responseText = data.content?.[0]?.text || "";
      } else if (providerInfo.provider === "Groq") {
        const res = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify({
              model: providerInfo.model,
              messages: [
                {
                  role: "user",
                  content: `${AUDIT_SYSTEM}\n\nPlease audit this rough work:\n\n${textInput}`,
                },
              ],
            }),
          },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || "Groq API error");
        responseText = data.choices?.[0]?.message?.content || "";
      } else {
        throw new Error(
          "Unknown API provider. Check your key in AI Tutor tab.",
        );
      }

      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch)
        throw new Error("AI returned unexpected format. Please try again.");
      let parsed: AuditResult;
      try {
        parsed = JSON.parse(jsonMatch[0]) as AuditResult;
      } catch {
        throw new Error("Could not parse audit response. Please try again.");
      }

      parsed.steps = parsed.steps.map((step) => {
        if (step.expression) {
          const cv = evalExpr(step.expression);
          if (cv !== null) return { ...step, calc_verified_value: String(cv) };
        }
        return step;
      });

      setAuditResult(parsed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      data-ocid="audit.panel"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 16,
        padding: "16px 16px 32px",
        maxWidth: 600,
        margin: "0 auto",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 2,
        }}
      >
        <Search size={20} color="#ff9500" />
        <div>
          <div
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: fg,
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 0.5,
            }}
          >
            Rough Work Auditor
          </div>
          <div style={{ fontSize: 12, color: subFg, marginTop: 1 }}>
            AI finds the exact line where you went wrong
          </div>
        </div>
      </div>

      {/* No key warning */}
      {!savedKey && (
        <div
          data-ocid="audit.no_key.error_state"
          style={{
            background: "rgba(249,115,22,0.1)",
            border: "1px solid rgba(249,115,22,0.4)",
            borderRadius: 10,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <AlertTriangle size={16} color="#f97316" />
          <span style={{ fontSize: 13, color: "#f97316" }}>
            No API key found. Go to the <strong>AI Tutor</strong> tab to add
            your key.
          </span>
        </div>
      )}

      {/* Input section */}
      <div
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
            marginBottom: 10,
          }}
        >
          Input Method
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          {(["text", "photo"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              data-ocid={`audit.${mode}.tab`}
              onClick={() => {
                setInputMode(mode);
                setError(null);
              }}
              style={{
                flex: 1,
                padding: "9px 0",
                borderRadius: 8,
                border:
                  inputMode === mode
                    ? "1.5px solid #ff9500"
                    : `1px solid ${border}`,
                background:
                  inputMode === mode ? "rgba(255,149,0,0.12)" : inputBg,
                color: inputMode === mode ? "#ff9500" : subFg,
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
                fontFamily: "'Rajdhani', sans-serif",
                letterSpacing: 0.5,
              }}
            >
              {mode === "text" ? "\u270d\ufe0f Text" : "\ud83d\udcf8 Photo"}
            </button>
          ))}
        </div>

        {inputMode === "photo" && (
          <div>
            {!photoPreview ? (
              <button
                type="button"
                data-ocid="audit.dropzone"
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: `2px dashed ${border}`,
                  borderRadius: 10,
                  padding: "32px 20px",
                  textAlign: "center",
                  cursor: "pointer",
                  background: inputBg,
                  color: subFg,
                  width: "100%",
                }}
              >
                <Camera
                  size={28}
                  color="#ff9500"
                  style={{ margin: "0 auto 10px" }}
                />
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: fg,
                    marginBottom: 4,
                  }}
                >
                  Tap to upload rough work photo
                </div>
                <div style={{ fontSize: 12 }}>
                  Camera or gallery \u2014 JPEG, PNG supported
                </div>
              </button>
            ) : (
              <div style={{ position: "relative" }}>
                <img
                  src={photoPreview}
                  alt="Rough work preview"
                  style={{
                    width: "100%",
                    maxHeight: 300,
                    objectFit: "contain",
                    borderRadius: 8,
                    background: "#000",
                  }}
                />
                <button
                  type="button"
                  data-ocid="audit.photo.delete_button"
                  onClick={handleClearPhoto}
                  style={{
                    position: "absolute",
                    top: 8,
                    right: 8,
                    background: "rgba(0,0,0,0.7)",
                    border: "none",
                    borderRadius: 99,
                    padding: "4px 10px",
                    color: "#fff",
                    fontSize: 11,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <XCircle size={13} /> Clear
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelect}
              style={{ display: "none" }}
            />
          </div>
        )}

        {inputMode === "text" && (
          <div>
            <textarea
              data-ocid="audit.textarea"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                "Paste or type your rough work here...\n\nExample:\nv\u00b2 = u\u00b2 + 2as\nv\u00b2 = 0 + 2 \u00d7 10 \u00d7 5\nv\u00b2 = 90\nv = 9.48 m/s"
              }
              rows={8}
              style={{
                width: "100%",
                background: inputBg,
                border: `1px solid ${border}`,
                borderRadius: 8,
                padding: "10px 12px",
                color: fg,
                fontSize: 13,
                outline: "none",
                resize: "vertical",
                fontFamily: "'JetBrains Mono', monospace",
                lineHeight: 1.6,
                boxSizing: "border-box",
              }}
            />
            <div style={{ fontSize: 11, color: subFg, marginTop: 6 }}>
              \ud83d\udca1 Write each step on a new line for best results
            </div>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div
          data-ocid="audit.error_state"
          style={{
            background: "rgba(239,68,68,0.1)",
            border: "1px solid rgba(239,68,68,0.4)",
            borderRadius: 10,
            padding: "12px 14px",
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
          }}
        >
          <AlertTriangle
            size={16}
            color="#ef4444"
            style={{ marginTop: 1, flexShrink: 0 }}
          />
          <span style={{ fontSize: 13, color: "#ef4444" }}>{error}</span>
        </div>
      )}

      {/* Audit Button */}
      {!auditResult && (
        <button
          type="button"
          data-ocid="audit.submit_button"
          onClick={handleAudit}
          disabled={isLoading || !savedKey}
          style={{
            width: "100%",
            padding: "14px 0",
            borderRadius: 10,
            border: "none",
            background: isLoading || !savedKey ? "#444" : "#ff9500",
            color: isLoading || !savedKey ? "#888" : "#000",
            fontWeight: 800,
            fontSize: 16,
            cursor: isLoading || !savedKey ? "not-allowed" : "pointer",
            fontFamily: "'Rajdhani', sans-serif",
            letterSpacing: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            transition: "background 0.15s",
          }}
        >
          {isLoading ? (
            <>
              <Loader2
                size={18}
                style={{ animation: "spin 1s linear infinite" }}
              />
              <span>Reading your work...</span>
            </>
          ) : (
            <>
              <Search size={18} />
              <span>Audit My Work</span>
            </>
          )}
        </button>
      )}

      {isLoading && (
        <div
          data-ocid="audit.loading_state"
          style={{
            textAlign: "center",
            color: subFg,
            fontSize: 13,
            padding: "4px 0",
          }}
        >
          AI is reading your full work before judging any step...
        </div>
      )}

      {/* Results */}
      {auditResult && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Overall verdict */}
          <div
            data-ocid="audit.result.panel"
            style={{
              border: `2px solid ${auditResult.concept_correct ? "rgba(34,197,94,0.5)" : "rgba(249,115,22,0.5)"}`,
              borderRadius: 12,
              padding: "14px 16px",
              background: auditResult.concept_correct
                ? "rgba(34,197,94,0.06)"
                : "rgba(249,115,22,0.06)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
              }}
            >
              {auditResult.concept_correct ? (
                <CheckCircle2 size={18} color="#22c55e" />
              ) : (
                <AlertTriangle size={18} color="#f97316" />
              )}
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: 1.2,
                  color: auditResult.concept_correct ? "#22c55e" : "#f97316",
                }}
              >
                {auditResult.concept_correct
                  ? "Concept: Correct"
                  : "Concept: Error"}
              </span>
            </div>
            <p
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: fg,
                margin: 0,
                lineHeight: 1.5,
              }}
            >
              {auditResult.overall_verdict}
            </p>
          </div>

          {/* Steps */}
          <div
            style={{
              background: sectionBg,
              border: `1px solid ${border}`,
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "10px 14px",
                borderBottom: `1px solid ${border}`,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: subFg,
                  textTransform: "uppercase",
                  letterSpacing: 1.2,
                }}
              >
                Step Audit
              </span>
            </div>
            <div style={{ padding: "6px 0" }}>
              {auditResult.steps.map((step, i) => (
                <div
                  key={`step-${step.step_num}-${i}`}
                  data-ocid={`audit.steps.item.${i + 1}`}
                  style={{
                    display: "flex",
                    gap: 12,
                    padding: "10px 14px",
                    borderBottom:
                      i < auditResult.steps.length - 1
                        ? `1px solid ${border}`
                        : "none",
                  }}
                >
                  <div style={{ flexShrink: 0, marginTop: 2 }}>
                    {step.status === "correct" && (
                      <CheckCircle2 size={16} color="#22c55e" />
                    )}
                    {step.status === "wrong" && (
                      <XCircle size={16} color="#ef4444" />
                    )}
                    {step.status === "skip" && (
                      <div
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 99,
                          border: "2px solid #888",
                        }}
                      />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 4,
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color:
                            step.status === "correct"
                              ? "#22c55e"
                              : step.status === "wrong"
                                ? "#ef4444"
                                : subFg,
                        }}
                      >
                        Step {step.step_num}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          background:
                            step.status === "correct"
                              ? "rgba(34,197,94,0.15)"
                              : step.status === "wrong"
                                ? "rgba(239,68,68,0.15)"
                                : "rgba(128,128,128,0.15)",
                          color:
                            step.status === "correct"
                              ? "#22c55e"
                              : step.status === "wrong"
                                ? "#ef4444"
                                : subFg,
                          padding: "2px 7px",
                          borderRadius: 99,
                          fontWeight: 700,
                        }}
                      >
                        {step.status === "correct"
                          ? "\u2713"
                          : step.status === "wrong"
                            ? "\u2717"
                            : "\u2014"}
                      </span>
                    </div>
                    <p
                      style={{
                        fontSize: 13,
                        color: fg,
                        margin: "0 0 6px",
                        lineHeight: 1.5,
                      }}
                    >
                      {step.note}
                    </p>
                    {step.status === "wrong" && step.student_value && (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <span style={{ fontSize: 12, color: "#ef4444" }}>
                          You wrote:{" "}
                          <code
                            style={{
                              fontFamily: "'JetBrains Mono', monospace",
                            }}
                          >
                            {step.student_value}
                          </code>
                        </span>
                        {(step.calc_verified_value || step.correct_value) && (
                          <span style={{ fontSize: 12, color: "#22c55e" }}>
                            Correct:{" "}
                            <code
                              style={{
                                fontFamily: "'JetBrains Mono', monospace",
                                fontWeight: 700,
                              }}
                            >
                              {step.calc_verified_value || step.correct_value}
                            </code>
                          </span>
                        )}
                        {step.calc_verified_value && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              background: "rgba(59,130,246,0.15)",
                              color: "#3b82f6",
                              padding: "2px 7px",
                              borderRadius: 99,
                              letterSpacing: 0.5,
                            }}
                          >
                            Calc verified
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* One Fix */}
          <div
            data-ocid="audit.fix.panel"
            style={{
              borderLeft: "3px solid #eab308",
              borderRadius: "0 10px 10px 0",
              background: isDark
                ? "rgba(234,179,8,0.07)"
                : "rgba(234,179,8,0.05)",
              border: "1px solid rgba(234,179,8,0.3)",
              borderLeftWidth: 3,
              borderLeftColor: "#eab308",
              padding: "12px 16px",
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#eab308",
                textTransform: "uppercase",
                letterSpacing: 1.2,
                marginBottom: 6,
              }}
            >
              \ud83c\udfaf One Fix
            </div>
            <p
              style={{
                fontSize: 14,
                color: fg,
                margin: 0,
                fontWeight: 500,
                lineHeight: 1.5,
              }}
            >
              {auditResult.one_fix}
            </p>
          </div>

          {/* Audit Another */}
          <button
            type="button"
            data-ocid="audit.reset.button"
            onClick={handleReset}
            style={{
              width: "100%",
              padding: "12px 0",
              borderRadius: 10,
              border: `1.5px solid ${border}`,
              background: "transparent",
              color: fg,
              fontWeight: 700,
              fontSize: 14,
              cursor: "pointer",
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 0.5,
            }}
          >
            Audit Another \u21a9
          </button>
        </div>
      )}

      <style>
        {
          "@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }"
        }
      </style>
    </div>
  );
}
