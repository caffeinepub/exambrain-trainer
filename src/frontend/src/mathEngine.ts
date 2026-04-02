export interface HistoryEntry {
  id: number;
  txt: string;
  res: string;
}

export class MathEngine {
  expression = "";
  cursorPos = 0;
  isFinal = false;
  history: HistoryEntry[] = [];
  private undoStack: Array<{ expression: string; cursorPos: number }> = [];
  private redoStack: Array<{ expression: string; cursorPos: number }> = [];

  constructor() {
    this.loadHistory();
    const saved = localStorage.getItem("ultimath_expr");
    if (saved) {
      this.expression = saved;
      this.cursorPos = saved.length;
    }
  }

  private saveState() {
    if (this.undoStack.length >= 20) this.undoStack.shift();
    this.undoStack.push({
      expression: this.expression,
      cursorPos: this.cursorPos,
    });
    this.redoStack = [];
  }

  insertText(text: string) {
    this.saveState();
    if (this.isFinal) {
      const ops = ["+", "-", "*", "/"];
      if (ops.includes(text)) {
        const res = this.evaluateLive();
        this.expression = res !== null ? String(res) : "";
        this.cursorPos = this.expression.length;
        this.isFinal = false;
      } else {
        this.expression = "";
        this.cursorPos = 0;
        this.isFinal = false;
      }
    }
    const ops = ["+", "-", "*", "/"];
    const left = this.expression.slice(0, this.cursorPos);
    const right = this.expression.slice(this.cursorPos);
    const lastChar = left.slice(-1);
    if (ops.includes(text) && ops.includes(lastChar)) {
      this.expression = `${left.slice(0, -1)}${text}${right}`;
    } else {
      this.expression = `${left}${text}${right}`;
      this.cursorPos += text.length;
    }
    this.persist();
  }

  backspace() {
    if (this.isFinal) {
      this.reset(false);
      return;
    }
    if (this.cursorPos === 0) return;
    this.saveState();
    this.expression =
      this.expression.slice(0, this.cursorPos - 1) +
      this.expression.slice(this.cursorPos);
    this.cursorPos--;
    this.persist();
  }

  deleteAtIndex(index: number) {
    if (index < 0 || index >= this.expression.length) return;
    this.saveState();
    this.expression =
      this.expression.slice(0, index) + this.expression.slice(index + 1);
    if (this.cursorPos > index) this.cursorPos--;
    this.persist();
  }

  toggleSign() {
    this.saveState();
    if (!this.expression) {
      this.expression = "-";
      this.cursorPos = 1;
      this.persist();
      return;
    }
    const singleNumRe = /^-?\d+\.?\d*$/;
    if (singleNumRe.test(this.expression)) {
      if (this.expression.startsWith("-")) {
        this.expression = this.expression.slice(1);
        this.cursorPos = Math.max(0, this.cursorPos - 1);
      } else {
        this.expression = `-${this.expression}`;
        this.cursorPos++;
      }
      this.persist();
      return;
    }
    const left = this.expression.slice(0, this.cursorPos);
    const numMatch = left.match(/(-?\d+\.?\d*)$/);
    if (numMatch) {
      const numStart = this.cursorPos - numMatch[0].length;
      const num = numMatch[1];
      const before = this.expression.slice(0, numStart);
      if (
        before.endsWith("-(") &&
        this.expression.slice(
          numStart + num.length,
          numStart + num.length + 1,
        ) === ")"
      ) {
        this.expression = `${before.slice(0, -2)}${num}${this.expression.slice(numStart + num.length + 1)}`;
        this.cursorPos -= 2;
      } else if (num.startsWith("-")) {
        this.expression = `${before}${num.slice(1)}${this.expression.slice(numStart + num.length)}`;
        this.cursorPos--;
      } else {
        this.expression = `${before}(-${num})${this.expression.slice(numStart + num.length)}`;
        this.cursorPos += 2;
      }
    }
    this.persist();
  }

  smartBracket() {
    const openCount = (this.expression.match(/\(/g) || []).length;
    const closeCount = (this.expression.match(/\)/g) || []).length;
    this.insertText(openCount > closeCount ? ")" : "(");
  }

  reset(saveToSoul: boolean): string | null {
    const saved = this.expression;
    this.expression = "";
    this.cursorPos = 0;
    this.isFinal = false;
    this.persist();
    return saveToSoul ? saved : null;
  }

  finalize() {
    if (!this.expression) return;
    const res = this.evaluateLive();
    if (res === null) return;
    const resStr = this.formatNumber(res);
    this.addToHistory(this.expression, resStr);
    this.isFinal = true;
  }

  evaluateLive(): number | null {
    if (!this.expression) return null;
    try {
      let expr = this.expression
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/(\d+\.?\d*)%/g, "($1/100)");
      if (/[+\-*/]$/.test(expr)) return null;
      // eslint-disable-next-line no-new-func
      const result = new Function(`return ${expr}`)() as number;
      if (!Number.isFinite(result)) return null;
      return result;
    } catch {
      return null;
    }
  }

  formatNumber(n: number): string {
    if (Number.isInteger(n) && Math.abs(n) < 1e15)
      return n.toLocaleString("en-US");
    return Number.parseFloat(n.toPrecision(10)).toLocaleString("en-US", {
      maximumFractionDigits: 8,
    });
  }

  getOperandCount(): number {
    if (!this.expression) return 0;
    return this.expression.split(/[+\-*/]/).filter((s) => s.trim() !== "")
      .length;
  }

  invertExpression() {
    const lastMinus = this.expression.lastIndexOf("-");
    if (lastMinus <= 0) return;
    const left = this.expression.substring(0, lastMinus);
    const right = this.expression.substring(lastMinus + 1);
    if (
      !Number.isNaN(Number.parseFloat(left.replace(/[()]/g, ""))) &&
      !Number.isNaN(Number.parseFloat(right))
    ) {
      this.saveState();
      this.expression = `${right}-${left}`;
      this.cursorPos = this.expression.length;
      this.persist();
    }
  }

  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push({
      expression: this.expression,
      cursorPos: this.cursorPos,
    });
    const state = this.undoStack.pop()!;
    this.expression = state.expression;
    this.cursorPos = state.cursorPos;
    this.isFinal = false;
    this.persist();
  }

  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push({
      expression: this.expression,
      cursorPos: this.cursorPos,
    });
    const state = this.redoStack.pop()!;
    this.expression = state.expression;
    this.cursorPos = state.cursorPos;
    this.persist();
  }

  addToHistory(txt: string, res: string) {
    const entry: HistoryEntry = { id: Date.now(), txt, res };
    this.history.unshift(entry);
    if (this.history.length > 50) this.history.pop();
    localStorage.setItem("ultimath_history", JSON.stringify(this.history));
  }

  loadHistory() {
    const s = localStorage.getItem("ultimath_history");
    if (s) {
      try {
        this.history = JSON.parse(s);
      } catch {
        this.history = [];
      }
    }
  }

  clearHistory() {
    this.history = [];
    localStorage.removeItem("ultimath_history");
  }

  exportHistory(): string {
    return this.history.map((h) => `${h.txt} = ${h.res}`).join("\n");
  }

  private persist() {
    localStorage.setItem("ultimath_expr", this.expression);
  }
}
