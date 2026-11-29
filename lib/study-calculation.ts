/** Bounded exact rational arithmetic. No eval, code execution, identifiers,
 * functions, network, symbolic algebra or physical-unit inference. */
type Rational = { n: bigint; d: bigint };
const invalid = (): never => { throw new Error("Calculation cannot be checked"); };
function rational(n: bigint, d = 1n): Rational {
  if (!d || n.toString(2).length > 256 || d.toString(2).length > 256) invalid();
  if (d < 0n) { n = -n; d = -d; }
  let a = n < 0n ? -n : n, b = d;
  while (b) { const next = a % b; a = b; b = next; }
  return { n: n / (a || 1n), d: d / (a || 1n) };
}
function decimal(value: string): Rational {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || value.replace(".", "").length > 16) invalid();
  const [whole, fractional = ""] = value.split(".");
  return rational(BigInt((whole || "0") + fractional), 10n ** BigInt(fractional.length));
}
function evaluate(expression: string): Rational {
  if (typeof expression !== "string" || !expression.trim() || expression.length > 160 || /[^0-9\s.+*/^()-]/.test(expression)) invalid();
  const tokens = expression.match(/(?:\d+(?:\.\d*)?|\.\d+)|[+*/^()-]/g) || [];
  if (tokens.length > 80 || tokens.join("") !== expression.replace(/\s/g, "")) invalid();
  let position = 0, depth = 0;
  const enter = () => { if (++depth > 24) invalid(); };
  function atom(): Rational {
    enter(); const token = tokens[position++]; let value: Rational;
    if (token === "(") { value = sum(); if (tokens[position++] !== ")") invalid(); }
    else value = decimal(token || "");
    depth--; return value;
  }
  function power(): Rational {
    const base = atom();
    if (tokens[position] !== "^") return base;
    position++; const exponent = unary();
    if (exponent.d !== 1n || exponent.n < -8n || exponent.n > 8n) invalid();
    const count = exponent.n < 0n ? -exponent.n : exponent.n;
    if (base.n === 0n && count === 0n) invalid();
    return exponent.n < 0n ? rational(base.d ** count, base.n ** count) : rational(base.n ** count, base.d ** count);
  }
  function unary(): Rational {
    enter(); let value: Rational;
    if (tokens[position] === "+" || tokens[position] === "-") { const sign = tokens[position++]; value = unary(); if (sign === "-") value = rational(-value.n, value.d); }
    else value = power();
    depth--; return value;
  }
  function product(): Rational {
    let value = unary();
    while (["*", "/"].includes(tokens[position])) {
      const operator = tokens[position++], right = unary();
      value = operator === "*" ? rational(value.n * right.n, value.d * right.d) : rational(value.n * right.d, value.d * right.n);
    }
    return value;
  }
  function sum(): Rational {
    let value = product();
    while (["+", "-"].includes(tokens[position])) {
      const sign = tokens[position++], right = product();
      value = rational(value.n * right.d + (sign === "+" ? 1n : -1n) * right.n * value.d, value.d * right.d);
    }
    return value;
  }
  const value = sum(); if (position !== tokens.length) invalid(); return value;
}
export interface StudyCalculation { expression: string; result: string; units: string; meaning: string; }
/** Pure arithmetic needs neither private-context planning nor a web search. */
export function studyArithmeticQuestion(question: string): { expression: string; calculation?: StudyCalculation } | null {
  const expression = question.trim().replace(/^(?:what is|calculate|compute|evaluate)\s+/i, "").replace(/\?$/, "").trim();
  if (!/^[0-9\s.+*/^()-]+$/.test(expression) || !/[+*/^()]|\d\s*-\s*\d/.test(expression)) return null;
  try {
    const value = evaluate(expression);
    const result = value.d === 1n ? String(value.n) : `${value.n}/${value.d}`;
    return { expression, calculation: { expression, result, units: "", meaning: "Requested arithmetic" } };
  } catch { return { expression: expression.slice(0, 160) }; }
}
export function checkStudyCalculations(input: unknown): StudyCalculation[] {
  if (!Array.isArray(input) || input.length > 6) return invalid();
  return input.map(value => {
    if (!value || typeof value !== "object" || Object.keys(value).sort().join() !== "expression,meaning,result,units" || typeof value.expression !== "string" || typeof value.result !== "string" || value.result.length > 60 || !/^-?\d+(?:\.\d+)?(?:\/\d+)?$/.test(value.result) || typeof value.units !== "string" || value.units.length > 40 || typeof value.meaning !== "string" || !value.meaning.trim() || value.meaning.length > 200) invalid();
    const actual = evaluate(value.expression), claimed = evaluate(value.result);
    if (actual.n !== claimed.n || actual.d !== claimed.d) invalid();
    return { expression: value.expression, result: value.result, units: value.units, meaning: value.meaning };
  });
}
