// Accuracy checks for the calculation engine. Run with: node --test
//
// Each expected value is the correct answer rounded to the 14 digits the
// calculator displays, worked out separately with high-precision arithmetic
// rather than copied from the calculator's own output.
const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluate, format, CalcError } = require("./calc.js");

const shows = (name, angle, cases) => {
  for (const [expression, expected] of cases) {
    test(`${name}: ${expression} = ${expected}`, () => {
      const shown = format(evaluate(expression, { angle }));
      assert.equal(shown.replaceAll("−", "-"), expected);
    });
  }
};

const fails = (name, angle, expressions) => {
  for (const expression of expressions) {
    test(`${name}: ${expression || "(empty)"} is an error`, () => {
      assert.throws(() => evaluate(expression, { angle }), CalcError);
    });
  }
};

shows("order of operations", "deg", [
  ["2+3*4", "14"],
  ["20-6/2", "17"],
  ["10-4-3", "3"],
  ["7-3+2", "6"],
  ["100/10/2", "5"],
  ["2*3^2", "18"],
  ["2^3^2", "512"],
  ["-2^2", "-4"],
  ["(-2)^2", "4"],
  ["2^-1", "0.5"],
  ["2*-3", "-6"],
]);

shows("brackets", "deg", [
  ["(2+3)*4", "20"],
  ["2*(3+(4-1))", "12"],
  ["((((7))))", "7"],
  ["(1+2)*(3+4)", "21"],
  ["-(3+4)", "-7"],
  ["10/(2+3)", "2"],
]);

shows("rounding", "deg", [
  ["0.1+0.2", "0.3"],
  ["0.3-0.1", "0.2"],
  ["0.1*3", "0.3"],
  ["1.1*3", "3.3"],
  ["1-0.9", "0.1"],
  ["0.1+0.2-0.3", "0"],
  ["4.35*100", "435"],
  ["1/3", "0.33333333333333"],
  ["1/3*3", "1"],
  ["1E-20+0", "1E-20"],
  ["2^53-1", "9007199254740991"],
]);

shows("degrees", "deg", [
  ["sin(0)", "0"],
  ["sin(30)", "0.5"],
  ["sin(-30)", "-0.5"],
  ["sin(180)", "0"],
  ["sin(360)", "0"],
  ["cos(60)", "0.5"],
  ["cos(90)", "0"],
  ["cos(180)", "-1"],
  ["tan(45)", "1"],
  ["asin(1)", "90"],
  ["acos(0.5)", "60"],
  ["atan(1)", "45"],
  // Far beyond a full turn.
  ["sin(1E20)", "-0.98480775301221"],
  ["cos(1E20)", "0.17364817766693"],
]);

shows("radians", "rad", [
  ["sin(0)", "0"],
  ["sin(1)", "0.8414709848079"],
  ["sin(pi/6)", "0.5"],
  ["sin(pi)", "0"],
  ["cos(pi/3)", "0.5"],
  ["cos(pi/2)", "0"],
  ["cos(pi)", "-1"],
  ["tan(pi/4)", "1"],
  ["asin(1)", "1.5707963267949"],
  ["atan(1)", "0.78539816339745"],
  ["sin(1E16)", "0.77968800660698"],
  ["cos(1E16)", "-0.62616819813309"],
  ["tan(1E16)", "-1.2451734357184"],
]);

shows("powers, roots, logs and factorials", "deg", [
  ["sqrt(16)", "4"],
  ["sqrt(2)", "1.4142135623731"],
  ["sqrt(2)^2", "2"],
  ["ln(e)", "1"],
  ["ln(1)", "0"],
  ["log(1000)", "3"],
  ["log(0.001)", "-3"],
  ["0!", "1"],
  ["5!", "120"],
  ["10!", "3628800"],
  ["170!", "7.257415615308E306"],
]);

fails("dividing by zero", "deg", ["1/0", "0/0", "5/(3-3)", "1/(0.1+0.2-0.3)"]);

fails("no real answer", "deg", [
  "sqrt(-1)", "ln(0)", "log(-5)", "asin(2)", "(-3)!", "2.5!", "tan(90)", "tan(270)",
]);

fails("no real answer in radians", "rad", ["tan(pi/2)", "asin(2)"]);

fails("mistyped input", "deg", ["", "()", "2+", "*3", "2+3)", "1.2.3", "foo(2)", "2e3", "2e-3"]);
