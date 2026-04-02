import { Grid2X2 } from "lucide-react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { AiTutor } from "./AiTutor";
import { AntiCalculator } from "./AntiCalculator";
import { ApproximationEngine } from "./ApproximationEngine";
import { RoughWorkAuditor } from "./RoughWorkAuditor";
import { MathEngine } from "./mathEngine";
import type { HistoryEntry } from "./mathEngine";

// ─── Batch Engine ───────────────────────────────────────────────────────────
interface BatchItem {
  txt: string;
  val: number;
}

function useBatchEngine() {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [current, setCurrent] = useState("");
  const [total, setTotal] = useState<number | null>(null);

  const input = (v: string) => setCurrent((p) => `${p}${v}`);
  const undoEntry = () => setCurrent((p) => p.slice(0, -1));
  const addItem = () => {
    try {
      const val = new Function(
        `return ${current.replace(/×/g, "*").replace(/÷/g, "/")}`,
      )() as number;
      if (!Number.isNaN(val)) {
        setItems((p) => [...p, { txt: current, val }]);
        setCurrent("");
        setTotal(null);
      }
    } catch {}
  };
  const compute = () => {
    const t = items.reduce((a, b) => a + b.val, 0);
    setTotal(t);
  };
  const clearAll = () => {
    setItems([]);
    setCurrent("");
    setTotal(null);
  };
  return {
    items,
    current,
    total,
    input,
    undoEntry,
    addItem,
    compute,
    clearAll,
  };
}

// ─── Finance & Date engines ──────────────────────────────────────────────────
function useFinanceEngine() {
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [months, setMonths] = useState("");
  const [result, setResult] = useState<{
    interest: number;
    total: number;
  } | null>(null);

  const calculate = () => {
    const p = Number.parseFloat(principal);
    const r = Number.parseFloat(rate);
    const t = Number.parseFloat(months);
    if (Number.isNaN(p) || Number.isNaN(r) || Number.isNaN(t)) return;
    const interest = (p * r * (t / 12)) / 100;
    setResult({ interest, total: p + interest });
  };
  return {
    principal,
    setPrincipal,
    rate,
    setRate,
    months,
    setMonths,
    result,
    calculate,
  };
}

function useDateEngine() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [days, setDays] = useState<number | null>(null);

  const calculate = () => {
    if (!start || !end) return;
    const d1 = new Date(start);
    const d2 = new Date(end);
    setDays(
      Math.ceil(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)),
    );
  };
  return { start, setStart, end, setEnd, days, calculate };
}

// ─── Main App ────────────────────────────────────────────────────────────────
export default function App() {
  const engineRef = useRef(new MathEngine());
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);
  const engine = engineRef.current;

  const [view, setView] = useState<
    "math" | "batch" | "finance" | "date" | "ai" | "audit" | "train" | "approx"
  >("math");
  const [theme, setTheme] = useState<"dark" | "light">(
    () =>
      (localStorage.getItem("ultimath_theme") as "dark" | "light") || "dark",
  );
  const [wallpaper, setWallpaper] = useState<string>(
    () => localStorage.getItem("ultimath_wallpaper") || "",
  );
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [soulValue, setSoulValue] = useState<string | null>(null);
  const [notchValue, setNotchValue] = useState<string | null>(null);
  const [auditSelection, setAuditSelection] = useState<number[]>([]);
  const [auditResult, setAuditResult] = useState<string | null>(null);

  const batch = useBatchEngine();
  const finance = useFinanceEngine();
  const dateEng = useDateEngine();

  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const soulTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef({ x: 0, y: 0, t: 0, fingers: 0 });
  const notchRef = useRef(notchValue);
  notchRef.current = notchValue;

  useEffect(() => {
    document.documentElement.classList.toggle("light-mode", theme === "light");
    localStorage.setItem("ultimath_theme", theme);
  }, [theme]);

  // Device orientation for gravity notch
  // biome-ignore lint/correctness/useExhaustiveDependencies: engine ref is stable, notchRef avoids stale closure
  useEffect(() => {
    let isTouching = false;
    let lastTilt = 0;
    const onTouchStart = () => {
      isTouching = true;
    };
    const onTouchEnd = () => {
      isTouching = false;
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (isTouching) return;
      const g = e.gamma;
      if (!g) return;
      const now = Date.now();
      if (now - lastTilt < 1000) return;
      if (g > 65 && engine.expression) {
        setNotchValue(engine.expression);
        engine.reset(false);
        forceUpdate();
        lastTilt = now;
      } else if (g < -40 && notchRef.current) {
        engine.insertText(notchRef.current);
        setNotchValue(null);
        forceUpdate();
        lastTilt = now;
      }
    };

    window.addEventListener("touchstart", onTouchStart);
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("deviceorientation", handleOrientation);
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, [engine]);

  // Key handler
  const handleKey = useCallback(
    (key: string) => {
      if (navigator.vibrate) navigator.vibrate(5);
      switch (key) {
        case "C": {
          const saved = engine.reset(true);
          if (saved) {
            setSoulValue(saved);
            if (soulTimerRef.current) clearTimeout(soulTimerRef.current);
            soulTimerRef.current = setTimeout(() => setSoulValue(null), 30000);
          }
          break;
        }
        case "=":
          engine.finalize();
          break;
        case "()":
          engine.smartBracket();
          break;
        case "neg":
          engine.toggleSign();
          break;
        default:
          engine.insertText(key);
      }
      forceUpdate();
    },
    [engine],
  );

  // Gesture handlers
  const onTouchStart = (e: React.TouchEvent) => {
    touchStart.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: Date.now(),
      fingers: e.touches.length,
    };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touchStart.current.x;
    const dy = e.changedTouches[0].clientY - touchStart.current.y;
    const dt = Date.now() - touchStart.current.t;
    const fingers = touchStart.current.fingers;

    if (fingers === 2 && (dy < -50 || dx < -50)) {
      const saved = engine.reset(true);
      if (saved) {
        setSoulValue(saved);
        if (soulTimerRef.current) clearTimeout(soulTimerRef.current);
        soulTimerRef.current = setTimeout(() => setSoulValue(null), 30000);
      }
      forceUpdate();
      return;
    }
    if (fingers === 1 && dt < 500) {
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          engine.backspace();
          forceUpdate();
        } else {
          engine.redo();
          forceUpdate();
        }
        return;
      }
      if (dy > 50 && Math.abs(dy) > Math.abs(dx)) {
        setHistoryOpen(true);
        return;
      }
      if (dy < -50 && Math.abs(dy) > Math.abs(dx)) {
        const el = document.elementFromPoint(
          touchStart.current.x,
          touchStart.current.y,
        ) as HTMLElement;
        if (el?.dataset.idx) {
          engine.deleteAtIndex(Number.parseInt(el.dataset.idx));
          forceUpdate();
        }
      }
    }
  };

  // Wallpaper handler
  const handleWallpaper = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const MAX = 800;
      const ratio = Math.min(MAX / img.width, MAX / img.height, 1);
      const canvas = document.createElement("canvas");
      canvas.width = img.width * ratio;
      canvas.height = img.height * ratio;
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL("image/jpeg", 0.7);
      if (compressed.length > 3_000_000) {
        return;
      }
      localStorage.setItem("ultimath_wallpaper", compressed);
      setWallpaper(compressed);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // Audit compare
  const runAudit = (h1: HistoryEntry, h2: HistoryEntry): string => {
    const getNums = (s: string) =>
      s
        .split(/[^0-9.]+/)
        .filter((n) => n)
        .map(Number);
    const nums1 = getNums(h1.txt);
    const nums2 = getNums(h2.txt);
    const map1: Record<string, number> = {};
    const map2: Record<string, number> = {};
    for (const n of nums1) map1[n] = (map1[n] || 0) + 1;
    for (const n of nums2) map2[n] = (map2[n] || 0) + 1;
    const diffs: Array<{ val: string; type: string }> = [];
    for (const k in map1) {
      const c1 = map1[k];
      const c2 = map2[k] || 0;
      for (let i = 0; i < c1 - c2; i++) diffs.push({ val: k, type: "missing" });
    }
    for (const k in map2) {
      const c1 = map1[k] || 0;
      const c2 = map2[k];
      for (let i = 0; i < c2 - c1; i++) diffs.push({ val: k, type: "extra" });
    }
    if (!diffs.length) return "MATCH";
    return diffs
      .map((d) => `${d.val} (${d.type === "missing" ? "In A" : "In B"})`)
      .join(", ");
  };

  const toggleAudit = (id: number) => {
    setAuditSelection((prev) => {
      let next: number[];
      if (prev.includes(id)) {
        next = prev.filter((i) => i !== id);
      } else {
        next = prev.length < 2 ? [...prev, id] : prev;
      }
      if (next.length === 2) {
        const h1 = engine.history.find((h) => h.id === next[0]);
        const h2 = engine.history.find((h) => h.id === next[1]);
        if (h1 && h2) setAuditResult(runAudit(h1, h2));
      } else {
        setAuditResult(null);
      }
      return next;
    });
  };

  // Live result
  const liveResult = engine.evaluateLive();
  const displayResult =
    liveResult !== null ? engine.formatNumber(liveResult) : "0";
  const isNegativeResult = liveResult !== null && liveResult < 0;

  // Render expression chars
  const renderExpression = () => {
    const caretSpan = (
      <span
        className="caret-blink"
        style={{
          display: "inline-block",
          width: 2,
          height: "1.2em",
          background: "var(--calc-accent)",
          verticalAlign: "text-bottom",
          marginLeft: 1,
        }}
      />
    );
    if (!engine.expression) return caretSpan;
    const chars = engine.expression.split("");
    const elements: React.ReactNode[] = [];
    for (let i = 0; i < chars.length; i++) {
      if (i === engine.cursorPos) {
        elements.push(<span key="caret">{caretSpan}</span>);
      }
      const ch = chars[i];
      const display = ch === "*" ? "×" : ch === "/" ? "÷" : ch;
      elements.push(
        <span
          key={`ch-${i}`}
          data-idx={String(i)}
          style={{ display: "inline-block" }}
        >
          {display}
        </span>,
      );
    }
    if (engine.cursorPos === chars.length) {
      elements.push(<span key="caret-end">{caretSpan}</span>);
    }
    return elements;
  };

  const exportHistory = () => {
    const content = engine.exportHistory();
    const blob = new Blob([content], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ultimath_history.txt";
    a.click();
  };

  const clearHistory = () => {
    engine.clearHistory();
    setAuditSelection([]);
    setAuditResult(null);
    forceUpdate();
  };

  // Keypad definition
  const keyRows = [
    [
      { label: "C", key: "C", cls: "key-c" },
      { label: "()", key: "()", cls: "" },
      { label: "%", key: "%", cls: "" },
      { label: "÷", key: "/", cls: "key-op" },
    ],
    [
      { label: "7", key: "7", cls: "" },
      { label: "8", key: "8", cls: "" },
      { label: "9", key: "9", cls: "" },
      { label: "×", key: "*", cls: "key-op" },
    ],
    [
      { label: "4", key: "4", cls: "" },
      { label: "5", key: "5", cls: "" },
      { label: "6", key: "6", cls: "" },
      { label: "−", key: "-", cls: "key-op" },
    ],
    [
      { label: "1", key: "1", cls: "" },
      { label: "2", key: "2", cls: "" },
      { label: "3", key: "3", cls: "" },
      { label: "+", key: "+", cls: "key-op" },
    ],
    [
      { label: "+/−", key: "neg", cls: "" },
      { label: "0", key: "0", cls: "" },
      { label: ".", key: ".", cls: "" },
      { label: "=", key: "=", cls: "key-eq" },
    ],
  ];

  return (
    <div
      className="app-root"
      style={{
        height: "100dvh",
        width: "100vw",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        background: wallpaper
          ? `url(${wallpaper}) center/cover no-repeat`
          : "var(--calc-bg)",
        color: "var(--calc-text)",
        fontFamily: "'Rajdhani', sans-serif",
        position: "relative",
      }}
    >
      {/* Soul Jar */}
      <button
        type="button"
        data-ocid="soul_jar.button"
        onClick={() => {
          if (soulValue) {
            engine.insertText(soulValue);
            setSoulValue(null);
            forceUpdate();
          }
        }}
        style={{
          position: "fixed",
          top: 16,
          left: 16,
          width: 56,
          height: 56,
          borderRadius: "50%",
          border: "1.5px solid var(--calc-accent)",
          background: "rgba(0,0,0,0.85)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 9999,
          cursor: "pointer",
          opacity: soulValue ? 1 : 0,
          transform: soulValue ? "scale(1)" : "scale(0)",
          transition: "opacity 0.3s, transform 0.3s",
          pointerEvents: soulValue ? "all" : "none",
        }}
      >
        <span style={{ fontSize: 18 }}>♻️</span>
        <span
          style={{
            fontSize: 9,
            color: "var(--calc-accent)",
            maxWidth: 44,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontFamily: "'Roboto Mono', monospace",
          }}
        >
          {soulValue?.slice(0, 8)}
        </span>
      </button>

      {/* Gravity Notch */}
      <div
        data-ocid="gravity_notch.panel"
        style={{
          position: "fixed",
          top: "50%",
          right: 0,
          transform: `translateY(-50%) translateX(${notchValue ? "0" : "100%"})`,
          transition: "transform 0.3s cubic-bezier(0.34,1.56,0.64,1)",
          width: 32,
          height: 96,
          background:
            "linear-gradient(to left, var(--calc-accent), transparent)",
          borderTopLeftRadius: 8,
          borderBottomLeftRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          writingMode: "vertical-rl",
          fontSize: 10,
          fontWeight: "bold",
          color: "black",
          letterSpacing: 2,
          zIndex: 9000,
        }}
      >
        MEM
      </div>

      {/* App Launcher Overlay */}
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          background: "rgba(0,0,0,0.96)",
          zIndex: 9800,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          opacity: launcherOpen ? 1 : 0,
          pointerEvents: launcherOpen ? "all" : "none",
          transition: "opacity 0.25s",
        }}
      >
        <h2
          style={{
            color: "white",
            letterSpacing: 3,
            marginBottom: 28,
            fontSize: 18,
            fontWeight: 700,
          }}
        >
          TOOLS
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            width: "100%",
            maxWidth: 320,
          }}
        >
          {(
            [
              { icon: "🧮", label: "Calculator", v: "math" as const },
              { icon: "📝", label: "Batch", v: "batch" as const },
              { icon: "💰", label: "Finance", v: "finance" as const },
              { icon: "📅", label: "Date", v: "date" as const },
              { icon: "🧠", label: "AI Tutor", v: "ai" as const },
              { icon: "🔍", label: "Audit", v: "audit" as const },
              { icon: "⚡", label: "No-Calc", v: "train" as const },
              { icon: "🎯", label: "MCQ Approx", v: "approx" as const },
            ] as const
          ).map(({ icon, label, v }) => (
            <button
              key={v}
              type="button"
              data-ocid={`launcher.${v}.button`}
              onClick={() => {
                setView(v);
                setLauncherOpen(false);
              }}
              style={{
                background: "rgba(255,255,255,0.08)",
                border: "1px solid #333",
                borderRadius: 16,
                padding: "18px 12px",
                color: "white",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                fontFamily: "'Rajdhani', sans-serif",
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: 1,
                transition: "background 0.15s",
              }}
            >
              <span style={{ fontSize: 22 }}>{icon}</span>
              {label}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 28, display: "flex", gap: 12 }}>
          <button
            type="button"
            data-ocid="launcher.theme.toggle"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            style={{
              border: "1px solid #444",
              color: "white",
              background: "transparent",
              padding: "10px 18px",
              borderRadius: 8,
              cursor: "pointer",
              fontFamily: "'Rajdhani', sans-serif",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            🎨 Theme
          </button>
          <button
            type="button"
            data-ocid="launcher.wallpaper.button"
            onClick={() => wallpaperInputRef.current?.click()}
            style={{
              border: "1px solid #444",
              color: "white",
              background: "transparent",
              padding: "10px 18px",
              borderRadius: 8,
              cursor: "pointer",
              fontFamily: "'Rajdhani', sans-serif",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            🖼️ Wallpaper
          </button>
        </div>
        {wallpaper && (
          <button
            type="button"
            onClick={() => {
              setWallpaper("");
              localStorage.removeItem("ultimath_wallpaper");
            }}
            style={{
              marginTop: 8,
              border: "1px solid #c00",
              color: "#ff453a",
              background: "transparent",
              padding: "6px 16px",
              borderRadius: 8,
              cursor: "pointer",
              fontFamily: "'Rajdhani', sans-serif",
              fontSize: 13,
            }}
          >
            Clear Wallpaper
          </button>
        )}
        <button
          type="button"
          onClick={() => setLauncherOpen(false)}
          style={{
            marginTop: 20,
            color: "#888",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            fontFamily: "'Rajdhani', sans-serif",
            fontSize: 14,
            letterSpacing: 1,
          }}
        >
          Close
        </button>
        <input
          ref={wallpaperInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleWallpaper(f);
          }}
        />
      </div>

      {/* History Drawer */}
      <div
        data-ocid="history.panel"
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          width: "100%",
          height: historyOpen ? "75%" : 0,
          background: "#fff",
          color: "#000",
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          transition: "height 0.4s cubic-bezier(0.19,1,0.22,1)",
          zIndex: 9500,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #eee",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            data-ocid="history.close_button"
            onClick={() => setHistoryOpen(false)}
            style={{
              background: "transparent",
              border: "1px solid #ccc",
              borderRadius: 8,
              padding: "4px 12px",
              cursor: "pointer",
              fontFamily: "'Rajdhani', sans-serif",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Close
          </button>
          <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: 1 }}>
            LOG &amp; AUDIT
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              data-ocid="history.export.button"
              onClick={exportHistory}
              style={{
                background: "transparent",
                border: "1px solid #ccc",
                borderRadius: 8,
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: 12,
                fontFamily: "'Rajdhani', sans-serif",
              }}
            >
              Txt
            </button>
            <button
              type="button"
              data-ocid="history.clear.button"
              onClick={clearHistory}
              style={{
                background: "transparent",
                border: "1px solid #ffaaaa",
                borderRadius: 8,
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: 12,
                color: "#c00",
                fontFamily: "'Rajdhani', sans-serif",
              }}
            >
              Clear
            </button>
          </div>
        </div>
        <div
          style={{
            padding: "8px 20px",
            fontSize: 11,
            color: "#888",
            background: "#f5f5f5",
            flexShrink: 0,
          }}
        >
          Tap expression to edit · Tap Audit on 2 items to compare
        </div>
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "0 20px",
            fontFamily: "'Roboto Mono', monospace",
          }}
        >
          {engine.history.length === 0 && (
            <div
              data-ocid="history.empty_state"
              style={{ padding: 20, color: "#999", textAlign: "center" }}
            >
              No history yet
            </div>
          )}
          {engine.history.map((h, idx) => (
            <div
              key={h.id}
              data-ocid={`history.item.${idx + 1}`}
              style={{
                padding: "12px 0",
                borderBottom: "1px solid #eee",
                background: auditSelection.includes(h.id)
                  ? "#e6f7ff"
                  : "transparent",
                borderLeft: auditSelection.includes(h.id)
                  ? "4px solid #00b0cc"
                  : "4px solid transparent",
                paddingLeft: auditSelection.includes(h.id) ? 8 : 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    engine.expression = h.txt;
                    engine.cursorPos = h.txt.length;
                    engine.isFinal = false;
                    forceUpdate();
                    setHistoryOpen(false);
                  }}
                  style={{
                    flex: 1,
                    textAlign: "left",
                    cursor: "pointer",
                    fontSize: 15,
                    color: "#000",
                    background: "transparent",
                    border: "none",
                    fontFamily: "'Roboto Mono', monospace",
                    padding: 0,
                  }}
                >
                  {h.txt}
                </button>
                <button
                  type="button"
                  onClick={() => toggleAudit(h.id)}
                  style={{
                    marginLeft: 8,
                    border: "1px solid #ccc",
                    background: "transparent",
                    borderRadius: 6,
                    padding: "2px 6px",
                    fontSize: 10,
                    cursor: "pointer",
                    color: auditSelection.includes(h.id) ? "#007aff" : "#555",
                    fontFamily: "'Rajdhani', sans-serif",
                  }}
                >
                  Audit
                </button>
              </div>
              <div
                style={{
                  textAlign: "right",
                  color: "#007aff",
                  fontWeight: "bold",
                  fontSize: 14,
                }}
              >
                = {h.res}
              </div>
            </div>
          ))}
        </div>
        {auditResult && (
          <div
            data-ocid="history.audit.panel"
            style={{
              padding: 16,
              borderTop: "1px solid #eee",
              flexShrink: 0,
              background: "#fff",
            }}
          >
            {auditResult === "MATCH" ? (
              <div
                style={{
                  color: "green",
                  fontWeight: "bold",
                  textAlign: "center",
                }}
              >
                ✅ PERFECT MATCH
              </div>
            ) : (
              <div>
                <span
                  style={{
                    fontWeight: "bold",
                    marginBottom: 6,
                    display: "block",
                    fontSize: 12,
                  }}
                >
                  Differences:
                </span>
                <span style={{ fontSize: 13, color: "#555" }}>
                  {auditResult}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── TOP BAR ── */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 24px",
          flexShrink: 0,
          zIndex: 50,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              fontWeight: 700,
              letterSpacing: 3,
              fontSize: 16,
              color: "var(--calc-text)",
            }}
          >
            ULTIMATH
          </span>
          <span
            style={{
              fontSize: 10,
              background: "rgba(0,243,255,0.1)",
              color: "var(--calc-accent)",
              padding: "2px 6px",
              borderRadius: 4,
              border: "1px solid rgba(0,243,255,0.2)",
              textTransform: "uppercase",
              letterSpacing: 1,
            }}
          >
            {view}
          </span>
        </div>
        <button
          type="button"
          data-ocid="nav.menu.button"
          onClick={() => setLauncherOpen(true)}
          style={{
            background: "transparent",
            border: "1px solid rgba(255,255,255,0.15)",
            color: "var(--calc-accent)",
            width: 40,
            height: 40,
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <Grid2X2 size={20} />
        </button>
      </header>

      {/* ── VIEWS ── */}
      {view === "math" && (
        <>
          {/* Display Area */}
          <main
            id="gesture-area"
            data-ocid="calc.canvas_target"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
              alignItems: "flex-end",
              padding: "0 24px 12px",
              position: "relative",
              touchAction: "none",
              minHeight: 0,
              userSelect: "none",
            }}
          >
            {/* Counter badge */}
            <div
              data-ocid="calc.counter.badge"
              style={{
                position: "absolute",
                bottom: 20,
                left: 16,
                fontFamily: "'Roboto Mono', monospace",
                fontSize: 12,
                color: "var(--calc-accent)",
                background: "rgba(0,243,255,0.08)",
                border: "1px solid rgba(0,243,255,0.2)",
                padding: "2px 8px",
                borderRadius: 6,
              }}
            >
              n={engine.getOperandCount()}
            </div>

            {/* Expression editor */}
            <button
              type="button"
              data-ocid="calc.expression.editor"
              onClick={(e) => {
                const el = e.target as HTMLElement;
                if (el.dataset.idx !== undefined) {
                  const idx = Number.parseInt(el.dataset.idx);
                  const rect = el.getBoundingClientRect();
                  engine.cursorPos =
                    e.clientX > rect.left + rect.width / 2 ? idx + 1 : idx;
                } else {
                  engine.cursorPos = engine.expression.length;
                }
                forceUpdate();
              }}
              style={{
                fontFamily: "'Roboto Mono', monospace",
                fontSize: 28,
                fontWeight: 700,
                color: "var(--calc-text)",
                textAlign: "right",
                width: "100%",
                marginBottom: 4,
                wordBreak: "break-all",
                cursor: "text",
                lineHeight: 1.3,
                minHeight: 40,
                background: "transparent",
                border: "none",
                padding: 0,
              }}
            >
              {renderExpression()}
            </button>

            {/* Result */}
            <div
              data-ocid="calc.result.panel"
              style={{
                fontFamily: "'Rajdhani', sans-serif",
                fontSize: 72,
                fontWeight: 600,
                lineHeight: 1,
                color: "var(--calc-accent)",
                textAlign: "right",
                width: "100%",
              }}
            >
              {displayResult}
            </div>

            {/* Inversion switch */}
            {isNegativeResult && (
              <button
                type="button"
                data-ocid="calc.flip.button"
                onClick={() => {
                  engine.invertExpression();
                  forceUpdate();
                }}
                style={{
                  position: "absolute",
                  bottom: 60,
                  right: 0,
                  background: "rgba(255,69,58,0.12)",
                  border: "1px solid var(--calc-danger)",
                  color: "var(--calc-danger)",
                  padding: "4px 12px",
                  borderRadius: 20,
                  fontSize: 11,
                  fontWeight: "bold",
                  letterSpacing: 1,
                  cursor: "pointer",
                  fontFamily: "'Rajdhani', sans-serif",
                }}
              >
                ↕ FLIP
              </button>
            )}
          </main>

          {/* Controls bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "0 24px 8px",
              flexShrink: 0,
            }}
          >
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                data-ocid="calc.logs.button"
                onClick={() => setHistoryOpen(true)}
                style={calcCtrlBtnStyle}
              >
                Logs
              </button>
              <button
                type="button"
                data-ocid="calc.audit.button"
                onClick={() => {
                  setHistoryOpen(true);
                  setAuditSelection([]);
                  setAuditResult(null);
                }}
                style={calcCtrlBtnStyle}
              >
                Audit
              </button>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                data-ocid="calc.undo.button"
                onClick={() => {
                  engine.undo();
                  forceUpdate();
                }}
                style={calcCtrlBtnStyle}
              >
                Undo
              </button>
              <button
                type="button"
                data-ocid="calc.redo.button"
                onClick={() => {
                  engine.redo();
                  forceUpdate();
                }}
                style={calcCtrlBtnStyle}
              >
                Redo
              </button>
              <button
                type="button"
                data-ocid="calc.del.button"
                onClick={() => {
                  engine.backspace();
                  forceUpdate();
                }}
                style={{ ...calcCtrlBtnStyle, color: "var(--calc-danger)" }}
              >
                Del
              </button>
            </div>
          </div>

          {/* Keypad */}
          <div
            data-ocid="calc.keypad.panel"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 12,
              padding: "0 16px 32px",
              flexShrink: 0,
            }}
          >
            {keyRows.flat().map(({ label, key, cls }) => {
              let bg = "var(--calc-key)";
              let color = "var(--calc-text)";
              let fontWeight: React.CSSProperties["fontWeight"] = 500;
              if (cls === "key-c") color = "var(--calc-danger)";
              if (cls === "key-op") {
                bg = "var(--calc-key-op)";
                color = "var(--calc-accent)";
              }
              if (cls === "key-eq") {
                bg = "var(--calc-accent)";
                color = "#000";
                fontWeight = 700;
              }
              return (
                <button
                  key={`key-${key}`}
                  type="button"
                  data-ocid={`calc.key.${key === "=" ? "eq" : key === "neg" ? "neg" : key}.button`}
                  onClick={() => handleKey(key)}
                  style={{
                    background: bg,
                    color,
                    fontWeight,
                    border: "none",
                    borderRadius: 16,
                    fontSize: 26,
                    fontFamily: "'Rajdhani', sans-serif",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: 64,
                    cursor: "pointer",
                    transition: "transform 0.15s",
                    WebkitTapHighlightColor: "transparent",
                  }}
                  onMouseDown={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.transform =
                      "scale(0.93)";
                  }}
                  onMouseUp={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.transform =
                      "none";
                  }}
                  onTouchStart={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.transform =
                      "scale(0.93)";
                  }}
                  onTouchEnd={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.transform =
                      "none";
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* ── BATCH VIEW ── */}
      {view === "batch" && (
        <main
          data-ocid="batch.panel"
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "0 20px",
              textAlign: "right",
              fontFamily: "'Roboto Mono', monospace",
            }}
          >
            {batch.items.length === 0 && (
              <div
                data-ocid="batch.empty_state"
                style={{ color: "#555", marginTop: 40, fontSize: 14 }}
              >
                Batch list empty...
              </div>
            )}
            {batch.items.map((item, i) => (
              <div
                key={`batch-${i}-${item.txt}`}
                data-ocid={`batch.item.${i + 1}`}
                style={{ color: "#aaa", fontSize: 16, marginBottom: 4 }}
              >
                #{i + 1}: {item.txt} = {item.val}
              </div>
            ))}
          </div>
          <div
            style={{
              borderTop: "1px solid rgba(255,255,255,0.1)",
              padding: "8px 20px 4px",
              textAlign: "right",
            }}
          >
            <span
              style={{
                fontFamily: "'Roboto Mono', monospace",
                fontSize: 32,
                color: "var(--calc-text)",
              }}
            >
              {batch.current}
            </span>
            <span
              className="caret-blink"
              style={{
                display: "inline-block",
                width: 2,
                height: "1.2em",
                background: "var(--calc-accent)",
                verticalAlign: "text-bottom",
                marginLeft: 1,
              }}
            />
          </div>
          {batch.total !== null && (
            <div
              data-ocid="batch.total.panel"
              style={{
                textAlign: "right",
                padding: "4px 20px",
                fontSize: 20,
                color: "var(--calc-accent)",
                fontFamily: "'Rajdhani', sans-serif",
              }}
            >
              TOTAL: {batch.total}
            </div>
          )}
          {/* Batch keypad */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 10,
              padding: "0 14px 28px",
              flexShrink: 0,
            }}
          >
            {(
              [
                ["7", "8", "9", "/"],
                ["4", "5", "6", "*"],
                ["1", "2", "3", "-"],
                ["0", ".", "⌫", "+"],
              ] as const
            )
              .flat()
              .map((k) => (
                <button
                  key={`bk-${k}`}
                  type="button"
                  data-ocid={`batch.key.${k}.button`}
                  onClick={() => {
                    if (k === "⌫") batch.undoEntry();
                    else batch.input(k);
                  }}
                  style={{
                    background: "var(--calc-key)",
                    color: ["/", "*", "-", "+"].includes(k)
                      ? "var(--calc-accent)"
                      : "var(--calc-text)",
                    border: "none",
                    borderRadius: 14,
                    fontSize: 22,
                    fontFamily: "'Rajdhani', sans-serif",
                    height: 56,
                    cursor: "pointer",
                    transition: "transform 0.15s",
                  }}
                >
                  {k === "/" ? "÷" : k === "*" ? "×" : k === "-" ? "−" : k}
                </button>
              ))}
            <button
              type="button"
              data-ocid="batch.add.button"
              onClick={batch.addItem}
              style={{
                gridColumn: "span 2",
                background: "rgba(0,243,255,0.08)",
                border: "1px solid var(--calc-accent)",
                color: "var(--calc-accent)",
                borderRadius: 14,
                fontSize: 15,
                fontFamily: "'Rajdhani', sans-serif",
                fontWeight: 700,
                height: 56,
                cursor: "pointer",
                letterSpacing: 1,
              }}
            >
              ADD ITEM
            </button>
            <button
              type="button"
              data-ocid="batch.total.button"
              onClick={batch.compute}
              style={{
                gridColumn: "span 2",
                background: "var(--calc-accent)",
                color: "#000",
                border: "none",
                borderRadius: 14,
                fontSize: 15,
                fontFamily: "'Rajdhani', sans-serif",
                fontWeight: 700,
                height: 56,
                cursor: "pointer",
                letterSpacing: 1,
              }}
            >
              TOTAL
            </button>
          </div>
        </main>
      )}

      {/* ── FINANCE VIEW ── */}
      {view === "finance" && (
        <main
          data-ocid="finance.panel"
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "24px 20px",
            overflowY: "auto",
          }}
        >
          <h2
            style={{
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: 2,
              marginBottom: 24,
              color: "var(--calc-accent)",
            }}
          >
            FINANCE CALCULATOR
          </h2>
          {(
            [
              {
                label: "PRINCIPAL",
                val: finance.principal,
                set: finance.setPrincipal,
                id: "fin-principal",
              },
              {
                label: "RATE (%)",
                val: finance.rate,
                set: finance.setRate,
                id: "fin-rate",
              },
              {
                label: "MONTHS",
                val: finance.months,
                set: finance.setMonths,
                id: "fin-months",
              },
            ] as const
          ).map(({ label, val, set, id }) => (
            <div
              key={id}
              style={{ width: "100%", maxWidth: 340, marginBottom: 20 }}
            >
              <div
                style={{
                  color: "var(--calc-accent)",
                  fontSize: 11,
                  marginBottom: 6,
                  letterSpacing: 2,
                  fontWeight: 700,
                  textTransform: "uppercase",
                }}
              >
                {label}
              </div>
              <input
                data-ocid={`finance.${id}.input`}
                type="number"
                value={val}
                onChange={(e) => set(e.target.value)}
                style={{
                  width: "100%",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.15)",
                  borderRadius: 10,
                  padding: 14,
                  color: "var(--calc-text)",
                  fontSize: 18,
                  outline: "none",
                  fontFamily: "'Roboto Mono', monospace",
                }}
              />
            </div>
          ))}
          <button
            type="button"
            data-ocid="finance.calculate.button"
            onClick={finance.calculate}
            style={{
              background: "var(--calc-accent)",
              color: "#000",
              border: "none",
              borderRadius: 28,
              padding: "14px 0",
              width: "100%",
              maxWidth: 340,
              fontSize: 16,
              fontWeight: 700,
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 1,
              cursor: "pointer",
              textTransform: "uppercase",
            }}
          >
            CALCULATE
          </button>
          {finance.result && (
            <div
              data-ocid="finance.result.panel"
              style={{ marginTop: 28, textAlign: "center" }}
            >
              <div
                style={{
                  fontSize: 32,
                  color: "var(--calc-accent)",
                  fontFamily: "'Rajdhani', sans-serif",
                  fontWeight: 600,
                }}
              >
                Interest: {finance.result.interest.toFixed(2)}
              </div>
              <div
                style={{
                  fontSize: 22,
                  color: "var(--calc-text)",
                  marginTop: 8,
                  fontFamily: "'Rajdhani', sans-serif",
                }}
              >
                Total: {finance.result.total.toFixed(2)}
              </div>
            </div>
          )}
        </main>
      )}

      {/* ── DATE VIEW ── */}
      {view === "date" && (
        <main
          data-ocid="date.panel"
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "24px 20px",
            overflowY: "auto",
          }}
        >
          <h2
            style={{
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: 2,
              marginBottom: 24,
              color: "var(--calc-accent)",
            }}
          >
            DATE CALCULATOR
          </h2>
          {(
            [
              {
                label: "START DATE",
                val: dateEng.start,
                set: dateEng.setStart,
                id: "date-start",
              },
              {
                label: "END DATE",
                val: dateEng.end,
                set: dateEng.setEnd,
                id: "date-end",
              },
            ] as const
          ).map(({ label, val, set, id }) => (
            <div
              key={id}
              style={{ width: "100%", maxWidth: 340, marginBottom: 20 }}
            >
              <div
                style={{
                  color: "var(--calc-accent)",
                  fontSize: 11,
                  marginBottom: 6,
                  letterSpacing: 2,
                  fontWeight: 700,
                  textTransform: "uppercase",
                }}
              >
                {label}
              </div>
              <input
                data-ocid={`date.${id}.input`}
                type="date"
                value={val}
                onChange={(e) => set(e.target.value)}
                style={{
                  width: "100%",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.15)",
                  borderRadius: 10,
                  padding: 14,
                  color: "var(--calc-text)",
                  fontSize: 18,
                  outline: "none",
                  fontFamily: "'Rajdhani', sans-serif",
                }}
              />
            </div>
          ))}
          <button
            type="button"
            data-ocid="date.calculate.button"
            onClick={dateEng.calculate}
            style={{
              background: "var(--calc-accent)",
              color: "#000",
              border: "none",
              borderRadius: 28,
              padding: "14px 0",
              width: "100%",
              maxWidth: 340,
              fontSize: 16,
              fontWeight: 700,
              fontFamily: "'Rajdhani', sans-serif",
              letterSpacing: 1,
              cursor: "pointer",
              textTransform: "uppercase",
            }}
          >
            COMPUTE DELTA
          </button>
          {dateEng.days !== null && (
            <div
              data-ocid="date.result.panel"
              style={{
                marginTop: 28,
                textAlign: "center",
                fontSize: 36,
                color: "var(--calc-accent)",
                fontFamily: "'Rajdhani', sans-serif",
                fontWeight: 600,
              }}
            >
              {dateEng.days} Days
            </div>
          )}
        </main>
      )}

      {view === "ai" && <AiTutor theme={theme} />}

      {view === "audit" && <RoughWorkAuditor theme={theme} />}

      {view === "train" && <AntiCalculator theme={theme} />}

      {view === "approx" && <ApproximationEngine theme={theme} />}

      {/* Footer */}
      <footer
        style={{
          textAlign: "center",
          fontSize: 10,
          color: "rgba(255,255,255,0.2)",
          paddingBottom: "env(safe-area-inset-bottom, 8px)",
          paddingTop: 4,
          flexShrink: 0,
        }}
      >
        © {new Date().getFullYear()}.{" "}
        <a
          href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(typeof window !== "undefined" ? window.location.hostname : "")}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "inherit" }}
        >
          Built with ❤️ using caffeine.ai
        </a>
      </footer>
    </div>
  );
}

// ─── Shared style helper ─────────────────────────────────────────────────────
const calcCtrlBtnStyle: React.CSSProperties = {
  background: "transparent",
  color: "rgba(255,255,255,0.5)",
  border: "none",
  padding: "6px 10px",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "'Rajdhani', sans-serif",
  textTransform: "uppercase",
  letterSpacing: 1,
};
