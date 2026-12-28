// Run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluate, format, CalcError } = require("./calc.js");

// Checks what the person would see, so results are compared after formatting.
const shows = (cases, options) => {
  for (const [expression, expected] of Object.entries(cases)) {
    assert.equal(format(evaluate(expression, options)), expected, expression);
  }
};

const fails = (cases, options) => {
  for (const [expression, message] of Object.entries(cases)) {
    assert.throws(
      () => evaluate(expression, options),
      (error) => error instanceof CalcError && message.test(error.message),
      expression
    );
  }
};

test("order of operations and brackets", () => {
  shows({
    "2+3×4": "14",
    "(2+3)×4": "20",
    "10-4-3": "3",
    "100/10/5": "2",
    "2*-3": "−6",
    "--5": "5",
    "((1+2)×(3+4": "21",
    "0.1+0.2": "0.3",
    "0.1+0.2-0.3": "0",
    "9007199254740991-9007199254740990": "1",
    "0×-5": "0",
  });
});

test("powers and roots", () => {
  shows({
    "2^10": "1024",
    "2^3^2": "512",
    "-2^2": "−4",
    "(-2)^2": "4",
    "2^-1": "0.5",
    "5²+2³": "33",
    "√16": "4",
    "√√16": "2",
    "√(9+16)": "5",
    "sqrt(2)": "1.4142135623731",
    "∛(-27)": "−3",
    "cbrt(8)": "2",
    "root(81,4)": "3",
    "root(-32,5)": "−2",
  });
});

test("implicit multiplication", () => {
  shows({
    "2π": "6.2831853071796",
    "2(3+4)": "14",
    "(1+2)(3+4)": "21",
    "2sin(30)": "1",
    "1/2π": "1.5707963267949",
    "2π^2": "19.739208802179",
  });
});

test("trigonometry in degrees", () => {
  shows({
    "sin(30)": "0.5",
    "cos(60)-0.5": "0",
    "sin(180)": "0",
    "cos(90)": "0",
    "cos(-180)": "−1",
    "sin(270)": "−1",
    "tan(45)": "1",
    "tan(180)": "0",
    "sin(0)": "0",
    "asin(1)": "90",
    "acos(0.5)": "60",
    "atan(1)": "45",
  });
  fails({ "tan(90)": /undefined/, "tan(-270)": /undefined/, "asin(2)": /−1 to 1/ });
});

test("trigonometry in radians", () => {
  const rad = { angle: "rad" };
  shows(
    {
      "sin(π)": "0",
      "sin(π/6)": "0.5",
      "cos(π)": "−1",
      "cos(π/2)": "0",
      "sin(1E-20)": "1E−20",
      "atan(1)×4": "3.1415926535898",
      "sin(1)": "0.8414709848079",
      "tanh(0)": "0",
    },
    rad
  );
  fails({ "tan(π/2)": /undefined/ }, rad);
});

test("trigonometry of large angles and in every quadrant", () => {
  shows({
    "sin(1E20)": "−0.98480775301221",
    "sin(3600000180)": "0",
    "cos(90-2^-20)-sin(2^-20)": "0",
    "tan(135)": "−1",
    "cos(200)": "−0.93969262078591",
    "sin(-100)": "−0.98480775301221",
  });
  shows(
    {
      "sin(1E16)": "0.77968800660698",
      "cos(1E16)": "−0.62616819813309",
      "tan(1E16)": "−1.2451734357184",
      "sin(1000π)": "0",
    },
    { angle: "rad" }
  );
});

test("logarithms, constants, factorials and percent", () => {
  shows({
    "ln(e)": "1",
    "ln(e^3)": "3",
    "log(1000)": "3",
    "log(125,5)": "3",
    "log2(8)": "3",
    "exp(0)": "1",
    "5!": "120",
    "0!": "1",
    "-3!": "−6",
    "2^3!": "64",
    "50%": "0.5",
    "200×10%": "20",
    "abs(-3)": "3",
  });
});

test("scientific notation is a capital E", () => {
  shows({
    "2E3": "2000",
    "1.5E-3": "0.0015",
    "1.5E−3": "0.0015",
    "2×e+3": "8.4365636569181",
    "2e^2": "14.778112197861",
    "20!": "2.4329020081766E18",
    "1E-9": "1E−9",
    "0.0001": "0.0001",
    "123456789012345.5": "1.2345678901235E14",
  });
  fails({ "2e3": /Write 2E3 for/, "2e-3": /Write 2E−3 for/, "2E": /power of ten/, "2E+": /power of ten/ });
});

test("formatted results can be typed back in", () => {
  for (const value of [-1.5e-9, 2.5e30, 0.125, -42, 1 / 3]) {
    const again = evaluate(format(value));
    assert.ok(Math.abs(again - value) <= Math.abs(value) * 1e-13, String(value));
  }
});

test("Ans is the previous result", () => {
  shows({ "Ans+1": "8", "2ans": "14" }, { ans: 7 });
});

test("clear errors", () => {
  fails({
    "": /Nothing to calculate/,
    "1/0": /divide by zero/,
    "0^-1": /divide by zero/,
    "√(-1)": /square root of a negative/,
    "(-8)^0.5": /negative/,
    "root(-16,4)": /even root/,
    "ln(0)": /above 0/,
    "log(5,1)": /base/,
    "2.5!": /whole number/,
    "(-1)!": /whole number/,
    "171!": /too large/,
    "10^400": /too large/,
    "2+": /isn't finished/,
    "×2": /missing before ×/,
    "2+×3": /missing before ×/,
    "()": /inside the brackets/,
    "sin()": /inside the brackets/,
    "2+3)": /without a matching/,
    "1,000": /commas/,
    "1.2.3": /Missing an operator before \.3/,
    "(2)3": /Missing an operator before 3/,
    "sin 30": /brackets after sin/,
    "root(8)": /needs 2 values/,
    "sin(1,2)": /at most 1 value$/,
    "foo(2)": /don't know "foo"/,
    "2 $ 3": /"\$"/,
    "constructor": /don't know/,
  });
  fails({ ["(".repeat(5000) + "1"]: /nested/, ["-".repeat(5000) + "1"]: /nested/ });
});
