# scicalc

A scientific calculator that runs in a web page. Plain HTML, CSS and JavaScript, with nothing to install or build.

## Use it

Open `index.html` in a browser. Click the keys or type.

| Key | Does |
| --- | --- |
| `Enter` or `=` | Calculate |
| `Esc` | Clear |
| `*` `/` `^` `!` `%` | Times, divide, power, factorial, percent |
| `pi`, `e`, `ans` | π, Euler's number, the previous answer |
| `sin(`, `sqrt(`, `ln(` … | Any function by name |

Functions: `sin cos tan asin acos atan sinh cosh tanh ln log log2 exp sqrt cbrt abs`, plus `root(x, n)` for the nth root and `log(x, base)` for any base.

## How it reads an expression

- `-2^2` is −4, and `2^3^2` is `2^9`.
- `2π` and `2(3+4)` multiply, with the same priority as `×`. So `1/2π` is `(1/2)×π`.
- `%` divides by 100. So `200+10%` is 200.1, not 220.
- A capital `E` means "times ten to the power" (`2E3` is 2000). A small `e` is always Euler's number, and `2e3` or `2e-3` is an error because it could mean either.
- Brackets left open at the end are closed for you.
- Answers are rounded to 14 digits for display.

## Files

- `calc.js`: the calculation engine. It parses expressions itself and never uses `eval`.
- `app.js`: the keypad, display and keyboard.
- `index.html`, `style.css`: the page.
- `calc.test.js`: engine tests. Run them with `node --test` (Node 18 or later).
