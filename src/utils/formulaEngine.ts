import type { SandboxCurveConfig } from '../types/course.ts';

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

const ALLOWED_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  abs: (x) => Math.abs(x),
  sqrt: (x) => Math.sqrt(Math.max(0, x)),
  pow: (a, b) => Math.pow(a, b),
  exp: (x) => Math.exp(Math.min(50, Math.max(-50, x))),
  log: (x) => Math.log(Math.max(1e-9, x)),
  clamp: (x, lo, hi) => Math.min(hi, Math.max(lo, x)),
  round: (x, decimals = 0) => {
    const factor = Math.pow(10, decimals);
    return Math.round(x * factor) / factor;
  },
};

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dotCount++;
        numStr += expr[i++];
      }
      const parsed = Number(numStr);
      if (dotCount > 1 || Number.isNaN(parsed)) {
        throw new Error(`Invalid numeric literal "${numStr}"`);
      }
      tokens.push({ type: 'number', value: parsed });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let name = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        name += expr[i++];
      }
      tokens.push({ type: 'ident', name });
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }
    throw new Error(`Unsupported character "${ch}" in formula`);
  }
  return tokens;
}

class Parser {
  private pos = 0;
  private readonly tokens: Token[];
  private readonly vars: Record<string, number>;

  constructor(tokens: Token[], vars: Record<string, number>) {
    this.tokens = tokens;
    this.vars = vars;
  }

  parse(): number {
    const value = this.parseExpression();
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected trailing token in formula');
    }
    return value;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        this.consume();
        const right = this.parseTerm();
        left = tok.op === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parsePower();
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        this.consume();
        const right = this.parsePower();
        if (tok.op === '/') {
          left = right === 0 ? 0 : left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    const tok = this.peek();
    if (tok?.type === 'op' && tok.op === '^') {
      this.consume();
      const exponent = this.parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  private parseUnary(): number {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      this.consume();
      const val = this.parseUnary();
      return tok.op === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) {
      throw new Error('Unexpected end of formula');
    }
    if (tok.type === 'number') {
      this.consume();
      return tok.value;
    }
    if (tok.type === 'ident') {
      this.consume();
      const next = this.peek();
      if (next?.type === 'paren' && next.value === '(') {
        this.consume();
        const args: number[] = [];
        if (!(this.peek()?.type === 'paren' && (this.peek() as { value: string }).value === ')')) {
          args.push(this.parseExpression());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseExpression());
          }
        }
        const close = this.consume();
        if (close?.type !== 'paren' || close.value !== ')') {
          throw new Error('Expected closing parenthesis after function call');
        }
        const fn = ALLOWED_FUNCTIONS[tok.name];
        if (!fn) {
          throw new Error(`Unsupported function "${tok.name}"`);
        }
        return fn(...args);
      }
      if (tok.name in this.vars) {
        return this.vars[tok.name];
      }
      if (tok.name === 'e') return Math.E;
      if (tok.name === 'pi') return Math.PI;
      throw new Error(`Unknown variable "${tok.name}"`);
    }
    if (tok.type === 'paren' && tok.value === '(') {
      this.consume();
      const value = this.parseExpression();
      const close = this.consume();
      if (close?.type !== 'paren' || close.value !== ')') {
        throw new Error('Unmatched opening parenthesis');
      }
      return value;
    }
    throw new Error('Invalid syntax in formula');
  }
}

export function evaluateFormula(
  formula: string,
  variables: Record<string, number>
): number {
  const tokens = tokenize(formula);
  if (tokens.length === 0) {
    return 0;
  }
  const parser = new Parser(tokens, variables);
  const result = parser.parse();
  if (!Number.isFinite(result)) {
    return 0;
  }
  return result;
}

export function isValidFormula(
  formula: string,
  sampleVariables: Record<string, number>
): boolean {
  try {
    const val = evaluateFormula(formula, sampleVariables);
    return Number.isFinite(val);
  } catch {
    return false;
  }
}

export interface CurvePoint {
  x: number;
  y: number;
}

export function sampleCurvePoints(
  curve: SandboxCurveConfig,
  variables: Record<string, number>,
  steps = 36
): CurvePoint[] {
  const points: CurvePoint[] = [];
  const count = Math.max(4, steps);
  const span = curve.xMax - curve.xMin;
  for (let i = 0; i <= count; i++) {
    const x = curve.xMin + (span * i) / count;
    const y = evaluateFormula(curve.yFormula, {
      ...variables,
      [curve.xVar]: x,
    });
    points.push({ x, y });
  }
  return points;
}

export type OutputStatus = 'NOMINAL' | 'ELEVATED' | 'LOW';

export function classifyOutputStatus(
  value: number,
  normalRange: [number, number]
): OutputStatus {
  const [minNormal, maxNormal] = normalRange;
  if (value < minNormal) return 'LOW';
  if (value > maxNormal) return 'ELEVATED';
  return 'NOMINAL';
}
