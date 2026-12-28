// Calculation engine: turns an expression such as "2sin(30)+√9" into a number.
// It has no knowledge of the page, so it can be tested on its own with Node.
//
// Grammar, loosest binding first:
//   sum     = product { (+|−) product }
//   product = unary { (×|÷) unary | power }      "2π" and "2(3)" multiply
//   unary   = (+|−) unary | power                −2^2 is −4
//   power   = postfix [ ^ unary ]                2^3^2 is 2^9
//   postfix = primary { ! | % }
//   primary = number | constant | ( sum ) | function( sum {, sum} ) | √ primary

const Calc = (() => {
  "use strict";

  class CalcError extends Error {}

  const fail = (message) => {
    throw new CalcError(message);
  };

  const MAX_DEPTH = 200;

  // ---- Maths helpers ----

  const nearInteger = (x) => Math.abs(x - Math.round(x)) < 1e-12;

  // Splits an angle into a whole number of right angles (modulo 4) and the rest,
  // in radians. isMultiple is true when nothing is left but rounding error, which
  // is what makes sin(π) exactly 0 and lets tan(90°) be reported as undefined.
  function splitAngle(x, unit) {
    const rightAngle = unit === "deg" ? 90 : Math.PI / 2;
    // The remainder of a division by 360 is exact, so degrees work at any size.
    const reduced = unit === "deg" ? x % 360 : x;
    const count = Math.round(reduced / rightAngle);
    const rest = reduced - count * rightAngle;
    const rounding = 4 * Number.EPSILON * Math.abs(x);
    // For very large angles rounding is too coarse to tell what was meant, so the
    // angle is taken as it stands.
    const isRounding = count !== 0 && rounding < 1e-9 && Math.abs(rest) <= rounding;
    return {
      quarter: ((count % 4) + 4) % 4,
      rest: unit === "deg" ? (rest * Math.PI) / 180 : rest,
      isMultiple: isRounding || (rest === 0 && (unit === "deg" || x === 0)),
    };
  }

  const fromRadians = (x, unit) => (unit === "deg" ? (x * 180) / Math.PI : x);

  // sin(30°) and cos(60°) come out one bit away from a half in floating point.
  const tidyHalf = (y) =>
    Math.abs(Math.abs(y) - 0.5) < 2 * Number.EPSILON ? Math.sign(y) * 0.5 : y;

  function sin(x, unit) {
    const { quarter, rest, isMultiple } = splitAngle(x, unit);
    if (isMultiple) return [0, 1, 0, -1][quarter];
    // Math.sin reduces radians more accurately than the subtraction above.
    if (unit === "rad") return tidyHalf(Math.sin(x));
    return tidyHalf([Math.sin(rest), Math.cos(rest), -Math.sin(rest), -Math.cos(rest)][quarter]);
  }

  function cos(x, unit) {
    const { quarter, rest, isMultiple } = splitAngle(x, unit);
    if (isMultiple) return [1, 0, -1, 0][quarter];
    if (unit === "rad") return tidyHalf(Math.cos(x));
    return tidyHalf([Math.cos(rest), -Math.sin(rest), -Math.cos(rest), Math.sin(rest)][quarter]);
  }

  function tan(x, unit) {
    const { quarter, rest, isMultiple } = splitAngle(x, unit);
    if (isMultiple) return quarter % 2 === 0 ? 0 : fail("tan is undefined at this angle");
    if (unit === "rad") return Math.tan(x);
    return quarter % 2 === 0 ? Math.tan(rest) : -1 / Math.tan(rest);
  }

  function add(a, b) {
    const sum = a + b;
    // 0.1+0.2−0.3 leaves 5.6E-17 behind; treat pure rounding residue as zero.
    if (Number.isInteger(a) && Number.isInteger(b)) return sum;
    const residue = 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
    return Math.abs(sum) < residue && a !== 0 && b !== 0 ? 0 : sum;
  }

  function divide(a, b) {
    if (b === 0) fail("Can't divide by zero");
    return a / b;
  }

  function power(base, exponent) {
    if (base === 0 && exponent < 0) fail("Can't divide by zero");
    const result = Math.pow(base, exponent);
    if (Number.isNaN(result)) fail("No real answer: fractional power of a negative number");
    return result;
  }

  function factorial(x) {
    if (x < -1e-12 || !nearInteger(x)) fail("Factorial needs a whole number, 0 or more");
    const n = Math.round(x);
    if (n > 170) fail("Result is too large");
    let result = 1;
    for (let i = 2; i <= n; i++) result *= i;
    return result;
  }

  function sqrt(x) {
    if (x < 0) fail("No real answer: square root of a negative number");
    return Math.sqrt(x);
  }

  function root(x, n) {
    if (n === 0) fail("The zeroth root is undefined");
    if (x < 0 && !(Number.isInteger(n) && n % 2 !== 0)) {
      fail("No real answer: even root of a negative number");
    }
    const estimate = Math.sign(x) * power(Math.abs(x), 1 / n);
    const whole = Math.round(estimate);
    return Math.pow(whole, n) === x ? whole : estimate;
  }

  function log(x, base = 10) {
    if (x <= 0) fail("Logarithm needs a number above 0");
    if (base <= 0 || base === 1) fail("Logarithm base must be above 0 and not 1");
    if (base === 10) return Math.log10(x);
    if (base === 2) return Math.log2(x);
    const estimate = Math.log(x) / Math.log(base);
    const whole = Math.round(estimate);
    return Math.pow(base, whole) === x ? whole : estimate;
  }

  function ln(x) {
    if (x <= 0) fail("Logarithm needs a number above 0");
    return Math.log(x);
  }

  const inverse = (name, fn) => (x, unit) => {
    if (Math.abs(x) > 1) fail(`${name} needs a number from −1 to 1`);
    return fromRadians(fn(x), unit);
  };

  // name: [fewest arguments, most arguments, function(args, angle unit)]
  const FUNCTIONS = {
    sin: [1, 1, ([x], unit) => sin(x, unit)],
    cos: [1, 1, ([x], unit) => cos(x, unit)],
    tan: [1, 1, ([x], unit) => tan(x, unit)],
    asin: [1, 1, ([x], unit) => inverse("asin", Math.asin)(x, unit)],
    acos: [1, 1, ([x], unit) => inverse("acos", Math.acos)(x, unit)],
    atan: [1, 1, ([x], unit) => fromRadians(Math.atan(x), unit)],
    sinh: [1, 1, ([x]) => Math.sinh(x)],
    cosh: [1, 1, ([x]) => Math.cosh(x)],
    tanh: [1, 1, ([x]) => Math.tanh(x)],
    ln: [1, 1, ([x]) => ln(x)],
    log: [1, 2, ([x, base]) => log(x, base)],
    log2: [1, 1, ([x]) => log(x, 2)],
    exp: [1, 1, ([x]) => Math.exp(x)],
    sqrt: [1, 1, ([x]) => sqrt(x)],
    cbrt: [1, 1, ([x]) => Math.cbrt(x)],
    root: [2, 2, ([x, n]) => root(x, n)],
    abs: [1, 1, ([x]) => Math.abs(x)],
  };

  const CONSTANTS = { pi: Math.PI, e: Math.E };

  // ---- Tokenizer ----

  // Longest first, so that "asin" is not read as "a" + "sin".
  const NAMES = [...Object.keys(FUNCTIONS), ...Object.keys(CONSTANTS), "ans"].sort(
    (a, b) => b.length - a.length
  );

  const SYMBOLS = {
    "+": "+", "-": "−", "−": "−", "*": "×", "×": "×", "·": "×", "/": "÷", "÷": "÷",
    "^": "^", "!": "!", "%": "%", "(": "(", ")": ")", ",": ",", "√": "√",
  };

  function tokenize(text) {
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      const rest = text.slice(i);
      const char = text[i];

      if (/\s/.test(char)) {
        i++;
        continue;
      }

      // Capital E is "times ten to the power"; small e is always Euler's number.
      const number = /^(\d+\.?\d*|\.\d+)(E[+\-−]?\d+)?/.exec(rest);
      if (number) {
        i += number[0].length;
        if (number[2] === undefined && text[i] === "E") fail("Add a power of ten after E");
        // "2e-3" is usually pasted scientific notation, but could be 2×e−3. Ask
        // rather than give an answer that may not be the one that was meant.
        const ambiguous = !number[2] && /^e([+\-−]?\d+)/.exec(text.slice(i));
        if (ambiguous) {
          const power = ambiguous[1].replace("-", "−");
          fail(`Write ${number[0]}E${power} for a power of ten, or ${number[0]}×e for Euler's number`);
        }
        const value = Number(number[0].replace("−", "-"));
        if (!Number.isFinite(value)) fail("Number is too large");
        tokens.push({ type: "number", value, text: number[0] });
        continue;
      }

      if (char === "π") {
        tokens.push({ type: "constant", value: Math.PI, text: "π" });
        i++;
        continue;
      }
      if (char === "∛") {
        tokens.push({ type: "function", name: "cbrt", text: "∛" });
        i++;
        continue;
      }
      if (char === "²" || char === "³") {
        tokens.push({ type: "^", text: "^" });
        tokens.push({ type: "number", value: char === "²" ? 2 : 3, text: char });
        i++;
        continue;
      }
      if (Object.hasOwn(SYMBOLS, char)) {
        tokens.push({ type: SYMBOLS[char], text: SYMBOLS[char] });
        i++;
        continue;
      }

      const word = /^[a-z]+/i.exec(rest);
      if (!word) fail(`"${String.fromCodePoint(text.codePointAt(i))}" isn't something I can calculate`);
      const lower = rest.toLowerCase();
      const name = NAMES.find((candidate) => lower.startsWith(candidate));
      if (!name) fail(`I don't know "${word[0]}"`);
      if (Object.hasOwn(FUNCTIONS, name)) tokens.push({ type: "function", name, text: name });
      else if (name === "ans") tokens.push({ type: "ans", text: "Ans" });
      else tokens.push({ type: "constant", value: CONSTANTS[name], text: name });
      i += name.length;
    }
    return tokens;
  }

  // ---- Parser: works out the value as it reads ----

  // Tokens that multiply when they directly follow a value. Numbers are left out
  // on purpose: "(2)3" or "1.2.3" is more likely a slip than a multiplication.
  const IMPLICIT = new Set(["constant", "ans", "function", "√", "("]);

  function evaluate(text, { angle = "deg", ans = 0 } = {}) {
    const tokens = tokenize(text);
    if (tokens.length === 0) fail("Nothing to calculate yet");
    let position = 0;
    let depth = 0;

    const peek = () => tokens[position]?.type;
    const accept = (type) => peek() === type && Boolean(tokens[position++]);

    const checked = (value) => {
      if (Number.isNaN(value)) fail("No real answer");
      if (!Number.isFinite(value)) fail("Result is too large");
      return value;
    };

    const nested = (parse) => {
      if (++depth > MAX_DEPTH) fail("Too many nested steps");
      const value = parse();
      depth--;
      return value;
    };

    function sum() {
      let value = product();
      for (;;) {
        if (accept("+")) value = checked(add(value, product()));
        else if (accept("−")) value = checked(add(value, -product()));
        else return value;
      }
    }

    function product() {
      let value = unary();
      for (;;) {
        if (accept("×")) value = checked(value * unary());
        else if (accept("÷")) value = checked(divide(value, unary()));
        else if (IMPLICIT.has(peek())) value = checked(value * powerOf());
        else return value;
      }
    }

    function unary() {
      if (accept("−")) return -nested(unary);
      if (accept("+")) return nested(unary);
      return powerOf();
    }

    function powerOf() {
      const base = postfix();
      return accept("^") ? checked(power(base, nested(unary))) : base;
    }

    function postfix() {
      let value = primary();
      for (;;) {
        if (accept("!")) value = factorial(value);
        else if (accept("%")) value /= 100;
        else return value;
      }
    }

    function primary() {
      const token = tokens[position++];
      if (!token) fail("The expression isn't finished");
      switch (token.type) {
        case "number":
        case "constant":
          return token.value;
        case "ans":
          return ans;
        case "√":
          return sqrt(nested(primary));
        case "(": {
          const value = nested(sum);
          closeBracket();
          return value;
        }
        case "function":
          return call(token);
        case ")":
          return fail(
            tokens[position - 2]?.type === "(" ? "Nothing inside the brackets" : "Something is missing before )"
          );
        default:
          return fail(`Something is missing before ${token.text}`);
      }
    }

    function call({ name, text: label }) {
      if (!accept("(")) fail(`Put brackets after ${label}, like ${label}(2)`);
      const args = [nested(sum)];
      while (accept(",")) args.push(nested(sum));
      closeBracket();
      const [fewest, most, fn] = FUNCTIONS[name];
      if (args.length < fewest) fail(`${label} needs ${fewest} values, separated by a comma`);
      if (args.length > most) fail(`${label} takes at most ${most} value${most > 1 ? "s" : ""}`);
      return checked(fn(args, angle));
    }

    // Brackets still open at the end are closed for you: "sin(30" works.
    function closeBracket() {
      if (!accept(")") && position < tokens.length) unexpected();
    }

    function unexpected() {
      const token = tokens[position];
      if (token.type === ")") fail("There is a ) without a matching (");
      if (token.type === ",") fail("Leave commas out of numbers");
      fail(`Missing an operator before ${token.text}`);
    }

    const value = sum();
    if (position < tokens.length) unexpected();
    return value === 0 ? 0 : value; // never −0
  }

  // ---- Number to text ----

  // Whole numbers that are held exactly are shown in full. Everything else is
  // rounded to 14 digits, which hides floating point noise. The output can be
  // typed back in as an expression.
  function format(value) {
    if (Number.isSafeInteger(value)) return String(value).replace("-", "−");
    const [mantissa, exponent] = value.toExponential(13).split("e");
    const power10 = Number(exponent);
    const text =
      power10 >= 14 || power10 < -6
        ? `${Number(mantissa)}E${power10}`
        : String(Number(value.toPrecision(14)));
    return text.replaceAll("-", "−");
  }

  return { evaluate, format, CalcError };
})();

if (typeof module !== "undefined") module.exports = Calc;
