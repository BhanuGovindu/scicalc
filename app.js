// Connects the page to the calculation engine in calc.js.
(() => {
  "use strict";

  const input = document.getElementById("expression");
  const result = document.getElementById("result");
  const announcement = document.getElementById("announcement");
  const inverseKey = document.getElementById("inverse");
  const angleKeys = [...document.querySelectorAll("[data-angle]")];

  const ANGLE_STORAGE_KEY = "scicalc.angle";

  let angle = "deg";
  let ans = 0;
  // Set after =, until the expression is changed. Holds the Ans value that the
  // finished calculation used, so it can be redone when the angle unit changes.
  let finished = null;

  // ---- Display ----

  function show(text, state) {
    result.textContent = text;
    result.className = "result";
    if (state) result.classList.add(state);
    if (text.length > 15) result.classList.add("long");
  }

  // While typing, show the answer so far. Errors wait until = is pressed,
  // because a half-typed expression is nearly always incomplete.
  function preview() {
    finished = null;
    announcement.textContent = "";
    if (input.value.trim() === "") return show("0", "preview");
    try {
      show(Calc.format(Calc.evaluate(input.value, { angle, ans })), "preview");
    } catch (error) {
      if (!(error instanceof Calc.CalcError)) throw error;
      show("", "preview");
    }
  }

  function calculate(previousAns = ans) {
    if (input.value.trim() === "") return;
    let text;
    try {
      const value = Calc.evaluate(input.value, { angle, ans: previousAns });
      text = Calc.format(value);
      ans = value;
      finished = { previousAns };
      show(text);
    } catch (error) {
      if (!(error instanceof Calc.CalcError)) throw error;
      text = error.message;
      finished = null;
      show(text, "error");
    }
    announcement.textContent = text;
  }

  // ---- Editing ----

  // Keeps the caret in view when the expression is longer than the screen.
  function revealCaret() {
    if (input.selectionEnd === input.value.length) input.scrollLeft = input.scrollWidth;
  }

  function insert(text) {
    if (finished) {
      // After an answer, an operator carries on from it and anything else starts afresh.
      input.value = /^[+−×÷^!%]/.test(text) ? "Ans" : "";
      input.setSelectionRange(input.value.length, input.value.length);
    }
    const { selectionStart: start, selectionEnd: end, value } = input;
    // "2" then 10ˣ means 2×10^(, not 210^(.
    if (text === "10^(" && /[\d.a-zπ!%)]\s*$/i.test(value.slice(0, start))) text = "×" + text;
    if (value.length - (end - start) + text.length > input.maxLength) return;
    input.setRangeText(text, start, end, "end");
    revealCaret();
    preview();
  }

  // Deletes what one key press typed, so "sin(" goes in one go.
  function backspace() {
    const { selectionStart: start, selectionEnd: end, value } = input;
    if (start !== end) {
      input.setRangeText("", start, end, "end");
    } else {
      const token = /(?:[a-z]+\d*\(|[√∛]\(|Ans|.)$/.exec(value.slice(0, start));
      if (token) input.setRangeText("", start - token[0].length, start, "end");
    }
    preview();
  }

  function clear() {
    input.value = "";
    preview();
  }

  const actions = { backspace, clear, equals: () => calculate() };

  // ---- Modes ----

  function setAngle(unit) {
    angle = unit;
    for (const key of angleKeys) key.setAttribute("aria-pressed", String(key.dataset.angle === unit));
    try {
      localStorage.setItem(ANGLE_STORAGE_KEY, unit);
    } catch {
      // Storage can be blocked; the choice then lasts until the page is closed.
    }
    if (finished) calculate(finished.previousAns);
    else preview();
  }

  function setInverse(on) {
    inverseKey.setAttribute("aria-pressed", String(on));
    for (const key of document.querySelectorAll("[data-inverse-insert]")) {
      const { dataset } = key;
      dataset.label ??= key.textContent;
      dataset.name ??= key.getAttribute("aria-label");
      key.textContent = on ? dataset.inverseLabel : dataset.label;
      key.setAttribute("aria-label", on ? dataset.inverseName : dataset.name);
    }
  }

  const inverseIsOn = () => inverseKey.getAttribute("aria-pressed") === "true";

  // ---- Keypad ----

  document.querySelector(".calculator").addEventListener("click", (event) => {
    const key = event.target.closest("button");
    if (!key) return;
    const { insert: text, inverseInsert, action, angle: unit } = key.dataset;
    if (unit) setAngle(unit);
    else if (key === inverseKey) setInverse(!inverseIsOn());
    else if (action) actions[action]();
    else if (inverseInsert && inverseIsOn()) {
      insert(inverseInsert);
      setInverse(false);
    } else insert(text);
    // Return to the expression after a tap or click. Someone pressing the keys
    // with Tab and Enter (detail 0) keeps their place on the keypad.
    if (event.detail > 0) input.focus();
  });

  // ---- Keyboard ----

  const TYPED = { "*": "×", "/": "÷", "-": "−" };
  const tidy = (text) => text.replace(/[*/-]/g, (char) => TYPED[char]);

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      clear();
      input.focus();
      return;
    }
    const onButton = event.target instanceof HTMLButtonElement;
    if (onButton && (event.key === "Enter" || event.key === " ")) return; // presses that button
    if (event.key === "Enter" || event.key === "=") {
      event.preventDefault();
      calculate();
    } else if (event.key.length === 1) {
      event.preventDefault(); // also stops / from opening Firefox's quick find
      input.focus();
      insert(tidy(event.key));
    } else if (event.key === "Backspace" && event.target !== input) {
      input.focus();
      backspace();
      event.preventDefault();
    }
  });

  // Pasting, cutting, dictation and the browser's own delete keys arrive here.
  input.addEventListener("beforeinput", (event) => {
    if (finished && event.inputType.startsWith("insert")) input.value = "";
  });
  input.addEventListener("input", () => {
    const { selectionStart, selectionEnd } = input;
    input.value = tidy(input.value);
    input.setSelectionRange(selectionStart, selectionEnd);
    preview();
  });

  // ---- Start ----

  try {
    if (localStorage.getItem(ANGLE_STORAGE_KEY) === "rad") angle = "rad";
  } catch {
    // Storage can be blocked; start in degrees.
  }
  setAngle(angle);
})();
